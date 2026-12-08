# Feedo Database Schema & Audit

## 1. Engine & ORM
- **Engine:** PostgreSQL (with PostGIS extension for radius discovery).
- **ORM:** Prisma (`prisma/schema.prisma`).
- **Migrations:** `prisma/migrations/20261207000000_radius_discovery_postgis/migration.sql`.

## 2. Core Models & Relationships
- **Identity & Access:** `User` (`@unique email, phone`) -> `Address[]`, `Cart`, `Order[]`, `DeliveryAssignment[]`, `DeliveryLocation[]`, `DisputeTicket[]`, `Notification[]`, `AuditLog[]`, `CoinTransaction[]`.
- **Restaurants & Catalog:** `Restaurant` (`@unique slug`) -> `RestaurantMember[]`, `MenuCategory[]`, `MenuItem[]` -> `ItemCustomizationGroup[]` -> `ItemCustomizationOption[]`, `BankVerification[]`, `RestaurantSettlement[]`.
- **Ordering & Payments:** `Cart` -> `CartItem[]`; `Order` (`@unique orderNumber`) -> `OrderItem[]`, `OrderStatusHistory[]`, `Payment[]`, `CouponRedemption[]`, `DeliveryAssignment`, `Review`. `WebhookEvent` (`@unique eventId`) ensures idempotent Razorpay webhook processing.
- **Delivery Fleet:** `DeliveryPartner` (`@unique applicationId, phone`), `DeliverySlotBooking`, `DeliveryIncentiveRecord`, `DeliveryLoginHistory`, `DriverEarning`.
- **Operations & Governance:** `PlatformConfig`, `Coupon` (`@unique code`), `DisputeTicket` (`@unique ticketNumber`) -> `DisputeMessage[]`, `DemandLog`.

## 3. Indexing & Integrity
- Foreign keys use `onDelete: Cascade` for owned child records (`Address`, `MenuItem`, `CartItem`, `OrderItem`) and `onDelete: Restrict` for financial/audit records (`Order.user`, `Order.restaurant`, `AuditLog.actor`, `DriverEarning.driver`).
- Composite & lookup indexes exist on `User(email, phone, role)`, `Restaurant(city, [isApproved, isActive, isOpen], [latitude, longitude])`, `Order(userId, restaurantId, orderStatus, createdAt)`, `Payment(orderId, providerOrderId)`, `DeliveryLocation(driverId, orderId, createdAt)`, and `DemandLog([latitude, longitude])`.

## 4. Sensitive Data Classification
- **Credentials:** `User.passwordHash` (bcrypt).
- **PII & Financial:** `User.email/phone`, `Address`, `DeliveryPartner` KYC/RC/DL/bank fields, `BankVerification` proofs, `Payment.providerPaymentId/providerSignature`.
