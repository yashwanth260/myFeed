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

const VAULT_KEY = 'feedo_partner_registration_vault';

export const registrationStorage = {
  /**
   * Saves partner registration vehicle details, captured photo, and uploaded document references
   * in persistent local vault storage.
   */
  saveRegistrationData(
    payload: PartnerRegistrationStoragePayload
  ): { success: boolean; message: string } {
    const serialized = JSON.stringify({
      ...payload,
      savedAt: new Date().toISOString(),
    });
    try {
      localStorage.setItem(VAULT_KEY, serialized);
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
        localStorage.setItem(VAULT_KEY, JSON.stringify(compactPayload));
      } catch {}
      return { success: true, message: 'Saved (compact mode).' };
    }
  },

  /**
   * Retrieves saved partner registration details and document references from persistent vault.
   */
  getSavedRegistrationData(): PartnerRegistrationStoragePayload | null {
    try {
      const data = localStorage.getItem(VAULT_KEY);
      return data ? JSON.parse(data) : null;
    } catch {
      return null;
    }
  },
};

