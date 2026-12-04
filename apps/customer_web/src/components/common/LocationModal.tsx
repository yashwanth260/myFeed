import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Address } from '../../types';
import { reverseGeocodeCoordinates } from '../../utils/geocoding';
import { AddressMapPicker } from './AddressMapPicker';
import { AvailabilityService } from '../../services/availabilityService';
import {
  MapPin,
  Navigation,
  Search,
  Plus,
  Check,
  X,
  Building,
  Home,
  Briefcase,
  Edit2,
  Trash2,
  Star,
  AlertCircle
} from 'lucide-react';

interface LocationModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialShowAddForm?: boolean;
}

export const LocationModal: React.FC<LocationModalProps> = ({ isOpen, onClose }) => {
  const { addresses, selectedAddress, setSelectedAddress, addAddress, editAddress, deleteAddress, setDefaultAddress } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [isDetecting, setIsDetecting] = useState(false);
  const [viewMode, setViewMode] = useState<'LIST' | 'ADD' | 'EDIT'>('LIST');

  // Form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [newType, setNewType] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [newFlat, setNewFlat] = useState('');
  const [newBuilding, setNewBuilding] = useState('');
  const [newStreet, setNewStreet] = useState('');
  const [newArea, setNewArea] = useState('');
  const [newCity, setNewCity] = useState('Bengaluru');
  const [newDistrict, setNewDistrict] = useState('Bengaluru Urban');
  const [newState, setNewState] = useState('Karnataka');
  const [newPincode, setNewPincode] = useState('560038');
  const [newLandmark, setNewLandmark] = useState('');
  const [newLat, setNewLat] = useState<number>(12.9716);
  const [newLng, setNewLng] = useState<number>(77.5946);
  const [formError, setFormError] = useState('');

  if (!isOpen) return null;

  const handleOpenAdd = () => {
    setEditingId(null);
    setNewType('Home');
    setNewFlat('');
    setNewBuilding('');
    setNewStreet('');
    setNewArea('');
    setNewCity('Bengaluru');
    setNewDistrict('Bengaluru Urban');
    setNewState('Karnataka');
    setNewPincode('560038');
    setNewLandmark('');
    setNewLat(12.9716);
    setNewLng(77.5946);
    setFormError('');
    setViewMode('ADD');
  };

  const handleOpenEdit = (addr: Address) => {
    setEditingId(addr.id);
    setNewType(addr.type);
    setNewFlat(addr.flatNumber);
    setNewBuilding(addr.buildingName || '');
    setNewStreet(addr.street);
    setNewArea(addr.areaLocality || '');
    setNewCity(addr.city);
    setNewDistrict(addr.district || 'Bengaluru Urban');
    setNewState(addr.state || 'Karnataka');
    setNewPincode(addr.pincode);
    setNewLandmark(addr.landmark || '');
    setNewLat(addr.latitude);
    setNewLng(addr.longitude);
    setFormError('');
    setViewMode('EDIT');
  };

  const resolveResilientPosition = (): Promise<{ latitude: number; longitude: number }> => {
    return new Promise((resolve, reject) => {
      const tryIpFallback = async () => {
        try {
          const r = await fetch('https://ipwho.is/');
          if (r.ok) {
            const j = await r.json();
            if (j?.success && typeof j.latitude === 'number' && typeof j.longitude === 'number') {
              resolve({ latitude: j.latitude, longitude: j.longitude });
              return;
            }
          }
        } catch {}
        reject(new Error('Location unavailable'));
      };

      if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
        tryIpFallback();
        return;
      }

      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
        () => {
          navigator.geolocation.getCurrentPosition(
            (pos2) => resolve({ latitude: pos2.coords.latitude, longitude: pos2.coords.longitude }),
            () => tryIpFallback(),
            { enableHighAccuracy: false, timeout: 8000, maximumAge: 60000 },
          );
        },
        { enableHighAccuracy: true, timeout: 5000, maximumAge: 30000 },
      );
    });
  };

  const handleDetectLocation = async () => {
    setIsDetecting(true);
    try {
      const { latitude, longitude } = await resolveResilientPosition();
      const geocoded = await reverseGeocodeCoordinates(latitude, longitude);
      const detected: Address = {
        id: 'gps_' + Date.now(),
        type: 'Other',
        label: 'Current GPS Location',
        name: selectedAddress?.name || 'Harsha Jaggi',
        phone: selectedAddress?.phone || '+91 98765 43210',
        flatNumber: geocoded.flatNumber || 'Current GPS Pin',
        buildingName: geocoded.buildingName,
        street: geocoded.street || 'Live GPS Location',
        areaLocality: geocoded.areaLocality || 'Devanahalli',
        city: geocoded.city || 'Devanahalli',
        district: geocoded.district || 'Bengaluru Rural',
        state: geocoded.state || 'Karnataka',
        pincode: geocoded.pincode || '562110',
        landmark: geocoded.landmark,
        latitude,
        longitude,
        isDefault: false,
      };
      addAddress(detected);
      setSelectedAddress(detected);
      onClose();
    } catch {
      setFormError('Could not detect GPS location. Please search or pin your address on the map.');
    } finally {
      setIsDetecting(false);
    }
  };

  const handleSaveForm = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!newFlat.trim()) {
      setFormError('House / Flat Number is required.');
      return;
    }
    if (!newStreet.trim()) {
      setFormError('Street / Road Name is required.');
      return;
    }
    if (!newCity.trim()) {
      setFormError('Village / City is required.');
      return;
    }
    if (!newState.trim()) {
      setFormError('State is required.');
      return;
    }
    const cleanPin = newPincode.replace(/\D/g, '');
    if (!/^[1-9][0-9]{5}$/.test(cleanPin)) {
      setFormError('Please enter a valid 6-digit Indian PIN code.');
      return;
    }

    if (viewMode === 'EDIT' && editingId) {
      editAddress(editingId, {
        type: newType,
        label: newType,
        flatNumber: newFlat.trim(),
        buildingName: newBuilding.trim() || undefined,
        street: newStreet.trim(),
        areaLocality: newArea.trim() || newStreet.trim(),
        city: newCity.trim(),
        district: newDistrict.trim() || undefined,
        state: newState.trim(),
        pincode: cleanPin,
        landmark: newLandmark.trim() || undefined,
        latitude: newLat,
        longitude: newLng
      });
    } else {
      addAddress({
        type: newType,
        label: newType,
        name: selectedAddress?.name || 'Harsha Jaggi',
        phone: selectedAddress?.phone || '+91 98765 43210',
        flatNumber: newFlat.trim(),
        buildingName: newBuilding.trim() || undefined,
        street: newStreet.trim(),
        areaLocality: newArea.trim() || newStreet.trim(),
        city: newCity.trim(),
        district: newDistrict.trim() || undefined,
        state: newState.trim(),
        pincode: cleanPin,
        landmark: newLandmark.trim() || undefined,
        latitude: newLat,
        longitude: newLng
      });
    }

    setViewMode('LIST');
  };

  const filteredAddresses = addresses.filter(
    (a) =>
      a.street.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.city.toLowerCase().includes(searchQuery.toLowerCase()) ||
      a.flatNumber.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/80 backdrop-blur-md">
      <div className="relative w-full max-w-lg bg-feedo-card border border-feedo-gold/30 rounded-3xl p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-white/10 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-feedo-gold/10 border border-feedo-gold/30 flex items-center justify-center text-feedo-gold">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold text-white">
                {viewMode === 'LIST'
                  ? 'Delivery Addresses'
                  : viewMode === 'ADD'
                  ? 'Add Delivery Address'
                  : 'Edit Delivery Address'}
              </h2>
              <p className="text-xs text-feedo-muted">
                {viewMode === 'LIST'
                  ? 'Select or manage your doorstep delivery addresses'
                  : 'GPS coordinates and full address details'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center text-gray-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* LIST VIEW */}
        {viewMode === 'LIST' && (
          <div className="space-y-4">
            {/* GPS Quick Detect Button */}
            <button
              onClick={handleDetectLocation}
              disabled={isDetecting}
              className="w-full py-3 px-4 rounded-2xl bg-feedo-gold/10 border border-feedo-gold/30 hover:bg-feedo-gold/20 flex items-center justify-between text-feedo-gold transition-all"
            >
              <div className="flex items-center gap-3">
                <Navigation className={`w-5 h-5 ${isDetecting ? 'animate-spin' : ''}`} />
                <div className="text-left">
                  <p className="text-xs sm:text-sm font-bold">Use Current Location</p>
                  <p className="text-[11px] text-feedo-gold/80">
                    {isDetecting ? 'Detecting via device GPS...' : 'Auto-detect via GPS & deliver here'}
                  </p>
                </div>
              </div>
              <span className="text-[11px] font-semibold px-2.5 py-1 rounded bg-feedo-gold text-black shadow-sm">
                {isDetecting ? 'Locating...' : 'Detect'}
              </span>
            </button>

            {/* Search Bar */}
            <div className="relative">
              <Search className="absolute left-3.5 top-3 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search saved addresses..."
                className="w-full bg-[#121217] border border-white/10 focus:border-feedo-gold/60 rounded-xl pl-10 pr-4 py-2 text-xs text-white placeholder-gray-500 focus:outline-none"
              />
            </div>

            {/* Address List Header */}
            <div className="flex items-center justify-between pt-1">
              <h3 className="text-xs uppercase tracking-wider font-bold text-gray-400">
                Saved Addresses ({addresses.length})
              </h3>
              <button
                onClick={handleOpenAdd}
                className="text-xs text-feedo-gold font-bold hover:underline flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Address</span>
              </button>
            </div>

            {/* Address Cards */}
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {filteredAddresses.map((addr) => {
                const isSelected = selectedAddress?.id === addr.id;
                const availability = AvailabilityService.checkLocationAvailability(addr.latitude, addr.longitude);

                return (
                  <div
                    key={addr.id}
                    className={`p-3.5 rounded-2xl border transition-all flex flex-col gap-2 ${
                      isSelected
                        ? 'bg-feedo-gold/10 border-feedo-gold shadow-gold-sm'
                        : 'bg-[#14141B] border-white/5 hover:border-white/20'
                    }`}
                  >
                    <div
                      className="flex items-start gap-3 cursor-pointer"
                      onClick={() => {
                        setSelectedAddress(addr);
                        onClose();
                      }}
                    >
                      <div
                        className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${
                          isSelected ? 'bg-feedo-gold text-black' : 'bg-white/5 text-gray-400'
                        }`}
                      >
                        {addr.type === 'Home' ? (
                          <Home className="w-4 h-4" />
                        ) : addr.type === 'Work' ? (
                          <Briefcase className="w-4 h-4" />
                        ) : (
                          <Building className="w-4 h-4" />
                        )}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-sm font-bold text-white">{addr.label}</span>
                          {addr.isDefault && (
                            <span className="text-[9px] bg-feedo-gold/20 text-feedo-gold px-1.5 py-0.5 rounded font-extrabold uppercase">
                              Default
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-gray-300 truncate mt-0.5">
                          {addr.flatNumber}
                          {addr.buildingName ? `, ${addr.buildingName}` : ''}, {addr.street}
                        </p>
                        <p className="text-[11px] text-gray-500">
                          {addr.areaLocality ? `${addr.areaLocality}, ` : ''}{addr.city} – {addr.pincode}
                        </p>
                      </div>

                      {isSelected && (
                        <div className="w-6 h-6 rounded-full bg-feedo-gold text-black flex items-center justify-center flex-shrink-0">
                          <Check className="w-3.5 h-3.5" />
                        </div>
                      )}
                    </div>

                    {/* Action Bar for each address: Set Default, Edit, Delete */}
                    <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs">
                      {!addr.isDefault ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setDefaultAddress(addr.id);
                          }}
                          className="text-[11px] text-gray-400 hover:text-feedo-gold flex items-center gap-1 transition-colors"
                        >
                          <Star className="w-3 h-3" />
                          <span>Set as Default</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-feedo-gold font-semibold flex items-center gap-1">
                          <Star className="w-3 h-3 fill-feedo-gold" />
                          <span>Primary Delivery Address</span>
                        </span>
                      )}

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenEdit(addr);
                          }}
                          className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white flex items-center gap-1 text-[11px] transition-colors"
                        >
                          <Edit2 className="w-3 h-3" />
                          <span>Edit</span>
                        </button>

                        {addresses.length > 1 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteAddress(addr.id);
                            }}
                            className="px-2 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/20 text-red-400 flex items-center gap-1 text-[11px] transition-colors"
                            title="Delete address"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-bold uppercase tracking-wider ${
                            availability.isAnyAvailable
                              ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30'
                              : 'bg-rose-500/20 text-rose-400 border border-rose-500/30'
                          }`}
                        >
                          {availability.isAnyAvailable ? 'Within 20 KM' : 'Outside 20 KM'}
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ADD OR EDIT FORM VIEW */}
        {(viewMode === 'ADD' || viewMode === 'EDIT') && (
          <form onSubmit={handleSaveForm} className="space-y-3">
            <div className="flex items-center justify-between mb-1">
              <span className="text-xs uppercase tracking-wider font-bold text-feedo-gold">
                {viewMode === 'ADD' ? 'Enter Delivery Details' : 'Update Delivery Details'}
              </span>
              <button
                type="button"
                onClick={() => setViewMode('LIST')}
                className="text-xs text-gray-400 hover:text-white"
              >
                Back to saved
              </button>
            </div>

            {formError && (
              <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-400 flex items-center gap-2">
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                <span>{formError}</span>
              </div>
            )}

            {/* Type selector */}
            <div>
              <label className="block text-[11px] font-bold text-gray-400 mb-1 uppercase tracking-wider">
                Address Type
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Home', 'Work', 'Other'] as const).map((t) => (
                  <button
                    type="button"
                    key={t}
                    onClick={() => setNewType(t)}
                    className={`py-2 text-xs font-semibold rounded-xl border flex items-center justify-center gap-1.5 transition-all ${
                      newType === t
                        ? 'bg-feedo-gold text-black border-feedo-gold font-bold shadow-gold-sm'
                        : 'bg-white/5 text-gray-300 border-white/10 hover:border-white/20'
                    }`}
                  >
                    {t === 'Home' && <Home className="w-3.5 h-3.5" />}
                    {t === 'Work' && <Briefcase className="w-3.5 h-3.5" />}
                    {t === 'Other' && <Building className="w-3.5 h-3.5" />}
                    <span>{t}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Interactive Map Picker */}
            <div>
              <label className="block text-[11px] font-bold text-gray-400 mb-1 uppercase tracking-wider">
                Pin Location on Map
              </label>
              <AddressMapPicker
                latitude={newLat}
                longitude={newLng}
                onLocationChange={(lat, lng) => {
                  setNewLat(lat);
                  setNewLng(lng);
                }}
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-0.5">House / Flat *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Flat 402"
                  value={newFlat}
                  onChange={(e) => setNewFlat(e.target.value)}
                  className="w-full bg-[#121217] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-0.5">Building Name</label>
                <input
                  type="text"
                  placeholder="e.g. Prestige Heights"
                  value={newBuilding}
                  onChange={(e) => setNewBuilding(e.target.value)}
                  className="w-full bg-[#121217] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-400 mb-0.5">Street / Road *</label>
              <input
                type="text"
                required
                placeholder="e.g. 12th Main Road"
                value={newStreet}
                onChange={(e) => setNewStreet(e.target.value)}
                className="w-full bg-[#121217] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-0.5">Area / Locality</label>
                <input
                  type="text"
                  placeholder="e.g. Indiranagar Stage 2"
                  value={newArea}
                  onChange={(e) => setNewArea(e.target.value)}
                  className="w-full bg-[#121217] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-0.5">Village / City *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Bengaluru"
                  value={newCity}
                  onChange={(e) => setNewCity(e.target.value)}
                  className="w-full bg-[#121217] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-0.5">State *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Karnataka"
                  value={newState}
                  onChange={(e) => setNewState(e.target.value)}
                  className="w-full bg-[#121217] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-gray-400 mb-0.5">PIN Code *</label>
                <input
                  type="text"
                  maxLength={6}
                  required
                  placeholder="6-digit PIN"
                  value={newPincode}
                  onChange={(e) => setNewPincode(e.target.value.replace(/\D/g, ''))}
                  className="w-full bg-[#121217] border border-white/10 rounded-xl px-3 py-2 text-xs text-white font-mono placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-gray-400 mb-0.5">Nearby Landmark (Optional)</label>
              <input
                type="text"
                placeholder="e.g. Near Indiranagar Club"
                value={newLandmark}
                onChange={(e) => setNewLandmark(e.target.value)}
                className="w-full bg-[#121217] border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-gray-500 focus:outline-none focus:border-feedo-gold/60"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setViewMode('LIST')}
                className="py-2.5 px-4 rounded-xl bg-white/5 text-gray-400 hover:text-white font-bold text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-gold-gradient text-black font-extrabold text-xs shadow-gold-sm hover:opacity-95 transition-all"
              >
                {viewMode === 'ADD' ? 'Save & Deliver Here' : 'Save Changes'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
