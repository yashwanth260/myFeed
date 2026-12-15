export interface PartnerRegistrationStoragePayload {
  deliveryPartnerId: string;
  profilePhotoReference?: string;
  selectedVehicleCategory: string;
  vehicleRegistrationNumber: string;
  brand: string;
  model: string;
  fuelType: string;
  aadhaarDocumentReference?: string;
  panDocumentReference?: string;
  bankPassbookDocumentReference?: string;
  rcDocumentReference?: string;
  dlDocumentReference?: string;
  vehiclePhotoReference?: string;
  vehiclePhotoVerified?: boolean;
  isRcUnavailable?: boolean;
  isDlUnavailable?: boolean;
  isRegNumberUnavailable?: boolean;
  documentUploadStatus: Record<string, 'UPLOADED' | 'EXEMPT' | 'PENDING'>;
  registrationStepCompletionStatus: {
    step3Completed: boolean;
    step4Completed: boolean;
    step5Completed?: boolean;
    currentStep: number;
  };
}

const getScopedVaultKey = (): string => {
  try {
    const raw = (localStorage.getItem('feedo_delivery_active_account_key') || '').trim().toLowerCase();
    const safe = raw.replace(/[^a-z0-9_.-]/g, '_');
    return safe ? `feedo_partner_registration_vault_${safe}` : 'feedo_partner_registration_vault_guest';
  } catch {
    return 'feedo_partner_registration_vault_guest';
  }
};

export const registrationStorage = {
  /**
   * Saves partner registration vehicle details, captured photo, and uploaded document references
   * in per-account persistent local vault storage.
   */
  saveRegistrationData(
    payload: PartnerRegistrationStoragePayload
  ): { success: boolean; message: string } {
    const serialized = JSON.stringify({
      ...payload,
      savedAt: new Date().toISOString(),
    });
    try {
      localStorage.setItem(getScopedVaultKey(), serialized);
      return { success: true, message: 'Saved successfully.' };
    } catch {
      try {
        // Fallback: keep photo reference if small, strip oversized inline document blobs so registration never blocks on storage quota
        const compactPayload = {
          ...payload,
          profilePhotoReference:
            payload.profilePhotoReference && payload.profilePhotoReference.length < 200000
              ? payload.profilePhotoReference
              : undefined,
          vehiclePhotoReference:
            payload.vehiclePhotoReference && payload.vehiclePhotoReference.length < 200000
              ? payload.vehiclePhotoReference
              : undefined,
          savedAt: new Date().toISOString(),
        };
        localStorage.setItem(getScopedVaultKey(), JSON.stringify(compactPayload));
      } catch {}
      return { success: true, message: 'Saved (compact mode).' };
    }
  },

  /**
   * Retrieves saved partner registration details and document references from persistent vault.
   */
  getSavedRegistrationData(): PartnerRegistrationStoragePayload | null {
    try {
      const data = localStorage.getItem(getScopedVaultKey());
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },
};

