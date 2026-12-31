import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  deleteObject,
  getDownloadURL,
  ref as storageRef,
  uploadBytesResumable,
} from 'firebase/storage';
import { auth, db, handleFirestoreError, OperationType, storage } from '../firebase/config';
import {
  evaluateRescheduleEligibility,
  redactAddressToZone,
  validateRescheduleSlot,
} from '../utils/bookingPolicy';
import type {
  AdminAuditLog,
  BookingCategory,
  BookingEventRecord,
  BookingOtpPrivateRecord,
  BookingRecord,
  BookingRequestRecord,
  CustomerProfile,
  CustomerVehicle,
  DriverCircleLabel,
  DriverCircleMemberRecord,
  DriverDocumentRecord,
  DriverDocumentStatus,
  DriverDocumentType,
  DriverEarningRecord,
  DriverLocationRecord,
  DriverPrivateInfo,
  DriverProfile,
  DriverTipRecord,
  DriverVerificationStatus,
  EmergencyIncidentRecord,
  EmergencyIncidentType,
  EmergencySeverity,
  EmergencyStatus,
  FareEstimateBreakdown,
  FavoriteDriverRecord,
  LocationSuggestion,
  NotificationCategory,
  NotificationRecord,
  PaymentMethodType,
  PaymentRecord,
  PayoutMethod,
  PayoutRecord,
  PricingRule,
  PromotionalCampaign,
  RecurringBookingRecord,
  RecurringFrequency,
  RecurringScheduleStatus,
  RefundRecord,
  ReviewRecord,
  ReviewStatus,
  ServiceArea,
  SupportTicketCategory,
  SupportTicketRecord,
  SupportTicketStatus,
  SystemSettingsRecord,
  TransmissionType,
  TripMessageRecord,
  UserPrivateContact,
  UserProfile,
  UserRole,
  VehicleHandoverChecklist,
} from '../types/domain';
import {
  bookingDraftSchema,
  customerOnboardingSchema,
  customerProfileUpdateSchema,
  driverDocumentMetadataSchema,
  driverOnboardingSchema,
  pricingRuleUpdateSchema,
  promotionalCampaignSchema,
  reviewSubmissionSchema,
  systemSettingsSchema,
  validateKycFile,
  vehicleSchema,
} from '../utils/validation';

export const HYDERABAD_DEFAULT_ZONES: Omit<ServiceArea, 'updatedAt'>[] = [
  {
    areaId: 'hyd_banjara_hills',
    city: 'Hyderabad',
    state: 'Telangana',
    zoneName: 'Banjara Hills & Jubilee Hills',
    centerLat: 17.4239,
    centerLng: 78.427,
    radiusKm: 10,
    active: true,
  },
  {
    areaId: 'hyd_hitec_gachibowli',
    city: 'Hyderabad',
    state: 'Telangana',
    zoneName: 'HITEC City, Madhapur & Gachibowli',
    centerLat: 17.4435,
    centerLng: 78.3772,
    radiusKm: 12,
    active: true,
  },
  {
    areaId: 'hyd_secunderabad',
    city: 'Hyderabad',
    state: 'Telangana',
    zoneName: 'Secunderabad & Begumpet',
    centerLat: 17.4399,
    centerLng: 78.4983,
    radiusKm: 11,
    active: true,
  },
  {
    areaId: 'hyd_shamshabad_rgia',
    city: 'Hyderabad',
    state: 'Telangana',
    zoneName: 'Shamshabad RGIA Airport Corridor',
    centerLat: 17.2403,
    centerLng: 78.4294,
    radiusKm: 15,
    active: true,
  },
];

export const HYDERABAD_DEFAULT_PRICING: Omit<PricingRule, 'updatedAt'>[] = [
  {
    ruleId: 'hyd_hourly',
    city: 'Hyderabad',
    bookingType: 'hourly',
    label: 'Hourly Chauffeur',
    baseFareInr: 249,
    hourlyRateInr: 149,
    includedHours: 1,
    nightSurchargeInr: 150,
    platformFeePercent: 8,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 99,
    active: true,
  },
  {
    ruleId: 'hyd_one_way',
    city: 'Hyderabad',
    bookingType: 'one_way',
    label: 'One-Way City Drop',
    baseFareInr: 349,
    hourlyRateInr: 159,
    includedHours: 2,
    nightSurchargeInr: 150,
    platformFeePercent: 8,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 99,
    active: true,
  },
  {
    ruleId: 'hyd_round_trip',
    city: 'Hyderabad',
    bookingType: 'round_trip',
    label: 'Round Trip',
    baseFareInr: 449,
    hourlyRateInr: 139,
    includedHours: 3,
    nightSurchargeInr: 150,
    platformFeePercent: 8,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 120,
    active: true,
  },
  {
    ruleId: 'hyd_half_day',
    city: 'Hyderabad',
    bookingType: 'half_day',
    label: 'Half-Day Package (4 hrs)',
    baseFareInr: 549,
    hourlyRateInr: 135,
    includedHours: 4,
    nightSurchargeInr: 150,
    platformFeePercent: 7,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 149,
    active: true,
  },
  {
    ruleId: 'hyd_full_day',
    city: 'Hyderabad',
    bookingType: 'full_day',
    label: 'Full-Day Package (8 hrs)',
    baseFareInr: 999,
    hourlyRateInr: 129,
    includedHours: 8,
    nightSurchargeInr: 200,
    platformFeePercent: 7,
    commissionPercent: 16,
    gstPercent: 5,
    cancellationFeeInr: 199,
    active: true,
  },
  {
    ruleId: 'hyd_scheduled',
    city: 'Hyderabad',
    bookingType: 'scheduled',
    label: 'Scheduled Advance',
    baseFareInr: 299,
    hourlyRateInr: 149,
    includedHours: 1,
    nightSurchargeInr: 150,
    platformFeePercent: 8,
    commissionPercent: 18,
    gstPercent: 5,
    cancellationFeeInr: 99,
    active: true,
  },
];

function generateId(prefix: string): string {
  const randomPart = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}

export async function fetchUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchAdminAccessDoc(
  uid: string,
): Promise<import('../types/domain').StaffAccessRecord | null> {
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    if (!snap.exists()) return null;
    const data = snap.data() as import('../types/domain').StaffAccessRecord;
    return {
      ...data,
      uid: data.uid || uid,
    };
  } catch {
    return null;
  }
}

export async function checkAdminDoc(uid: string): Promise<boolean> {
  const access = await fetchAdminAccessDoc(uid);
  return Boolean(access && access.active !== false);
}

export async function fetchUserPrivateContact(uid: string): Promise<UserPrivateContact | null> {
  const path = `users/${uid}/private/contact`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
    return snap.exists() ? (snap.data() as UserPrivateContact) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function registerCustomerAccount(
  uid: string,
  email: string,
  phoneFallback: string,
  rawInput: unknown,
): Promise<void> {
  const data = customerOnboardingSchema.parse(rawInput);
  const now = serverTimestamp();

  const userPath = `users/${uid}`;
  try {
    const existingUser = await getDoc(doc(db, 'users', uid));
    if (!existingUser.exists()) {
      await setDoc(doc(db, 'users', uid), {
        uid,
        fullName: data.fullName,
        role: 'customer',
        accountStatus: 'active',
        phoneVerified: Boolean(phoneFallback),
        city: data.city,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await updateDoc(doc(db, 'users', uid), {
        fullName: data.fullName,
        city: data.city,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  const contactPath = `users/${uid}/private/contact`;
  try {
    const existingContact = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
    if (!existingContact.exists()) {
      await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
        uid,
        phoneNumber: data.phoneNumber || phoneFallback,
        email,
        updatedAt: now,
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'private', 'contact'), {
        phoneNumber: data.phoneNumber || phoneFallback,
        email,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, contactPath);
  }

  const customerPath = `customers/${uid}`;
  try {
    const existingCustomer = await getDoc(doc(db, 'customers', uid));
    if (!existingCustomer.exists()) {
      await setDoc(doc(db, 'customers', uid), {
        customerId: uid,
        uid,
        fullName: data.fullName,
        city: data.city,
        defaultAddress: data.defaultAddress,
        savedAddresses: [data.defaultAddress],
        createdAt: now,
        updatedAt: now,
      });
    } else {
      const prevAddresses = (existingCustomer.data().savedAddresses as string[] | undefined) ?? [];
      const nextAddresses = prevAddresses.includes(data.defaultAddress)
        ? prevAddresses
        : [data.defaultAddress, ...prevAddresses].slice(0, 10);
      await updateDoc(doc(db, 'customers', uid), {
        fullName: data.fullName,
        city: data.city,
        defaultAddress: data.defaultAddress,
        savedAddresses: nextAddresses,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, customerPath);
  }
}

export async function registerDriverAccount(
  uid: string,
  email: string,
  phoneFallback: string,
  rawInput: unknown,
): Promise<void> {
  const data = driverOnboardingSchema.parse(rawInput);
  const now = serverTimestamp();

  const userPath = `users/${uid}`;
  try {
    const existingUser = await getDoc(doc(db, 'users', uid));
    if (!existingUser.exists()) {
      await setDoc(doc(db, 'users', uid), {
        uid,
        fullName: data.fullName,
        role: 'driver',
        accountStatus: 'pending_verification',
        phoneVerified: Boolean(phoneFallback),
        city: data.city,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await updateDoc(doc(db, 'users', uid), {
        fullName: data.fullName,
        city: data.city,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, userPath);
  }

  const contactPath = `users/${uid}/private/contact`;
  try {
    const existingContact = await getDoc(doc(db, 'users', uid, 'private', 'contact'));
    if (!existingContact.exists()) {
      await setDoc(doc(db, 'users', uid, 'private', 'contact'), {
        uid,
        phoneNumber: data.phoneNumber || phoneFallback,
        email,
        updatedAt: now,
      });
    } else {
      await updateDoc(doc(db, 'users', uid, 'private', 'contact'), {
        phoneNumber: data.phoneNumber || phoneFallback,
        email,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, contactPath);
  }

  const driverPath = `drivers/${uid}`;
  try {
    const existingDriver = await getDoc(doc(db, 'drivers', uid));
    if (!existingDriver.exists()) {
      await setDoc(doc(db, 'drivers', uid), {
        driverId: uid,
        uid,
        fullName: data.fullName,
        experienceYears: data.experienceYears,
        languages: data.languages,
        serviceAreas: data.serviceAreas,
        transmissionCapabilities: data.transmissionCapabilities,
        verificationStatus: 'pending',
        availabilityStatus: 'offline',
        averageRating: 0,
        totalTrips: 0,
        city: data.city,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await updateDoc(doc(db, 'drivers', uid), {
        fullName: data.fullName,
        experienceYears: data.experienceYears,
        languages: data.languages,
        serviceAreas: data.serviceAreas,
        transmissionCapabilities: data.transmissionCapabilities,
        city: data.city,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, driverPath);
  }

  const driverInfoPath = `drivers/${uid}/private/info`;
  try {
    const existingDriverInfo = await getDoc(doc(db, 'drivers', uid, 'private', 'info'));
    if (!existingDriverInfo.exists()) {
      await setDoc(doc(db, 'drivers', uid, 'private', 'info'), {
        driverId: uid,
        phoneNumber: data.phoneNumber || phoneFallback,
        email,
        licenceNumber: data.licenceNumber,
        licenceExpiry: data.licenceExpiry,
        aadhaarLast4: data.aadhaarLast4,
        documentsReady: false,
        updatedAt: now,
      });
    } else {
      await updateDoc(doc(db, 'drivers', uid, 'private', 'info'), {
        phoneNumber: data.phoneNumber || phoneFallback,
        email,
        licenceNumber: data.licenceNumber,
        licenceExpiry: data.licenceExpiry,
        aadhaarLast4: data.aadhaarLast4,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, driverInfoPath);
  }
}

export async function fetchCustomerProfile(uid: string): Promise<CustomerProfile | null> {
  const path = `customers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'customers', uid));
    return snap.exists() ? (snap.data() as CustomerProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateCustomerEmergencyContact(
  uid: string,
  emergencyContactName: string,
  emergencyContactPhone: string,
): Promise<void> {
  const path = `users/${uid}/private/contact`;
  try {
    const ref = doc(db, 'users', uid, 'private', 'contact');
    const existing = await getDoc(ref);
    if (!existing.exists()) {
      await setDoc(ref, {
        uid,
        phoneNumber: auth.currentUser?.phoneNumber ?? '',
        email: auth.currentUser?.email ?? '',
        emergencyContactName: emergencyContactName.trim().slice(0, 100),
        emergencyContactPhone: emergencyContactPhone.trim().slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        emergencyContactName: emergencyContactName.trim().slice(0, 100),
        emergencyContactPhone: emergencyContactPhone.trim().slice(0, 20),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listCustomerVehicles(customerId: string): Promise<CustomerVehicle[]> {
  const path = 'customer_vehicles';
  try {
    const q = query(
      collection(db, path),
      where('customerId', '==', customerId),
      limit(25),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as CustomerVehicle);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createCustomerVehicle(
  customerId: string,
  rawInput: unknown,
): Promise<CustomerVehicle> {
  const parsed = vehicleSchema.parse(rawInput);
  const vehicleId = generateId('veh');
  const now = serverTimestamp();

  const payload = {
    vehicleId,
    customerId,
    vehicleType: parsed.vehicleType,
    brand: parsed.brand,
    model: parsed.model,
    registrationNumber: parsed.registrationNumber,
    transmissionType: parsed.transmissionType,
    fuelType: parsed.fuelType,
    ...(parsed.nickname ? { nickname: parsed.nickname } : {}),
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'customer_vehicles', vehicleId), payload);
    return { ...payload, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customer_vehicles/${vehicleId}`);
  }
}

export async function updateCustomerProfile(
  uid: string,
  rawInput: unknown,
): Promise<void> {
  const parsed = customerProfileUpdateSchema.parse(rawInput);
  const now = serverTimestamp();

  const normalizedAddresses = Array.from(
    new Set([parsed.defaultAddress, ...parsed.savedAddresses.map((a) => a.trim()).filter(Boolean)]),
  ).slice(0, 10);

  try {
    await updateDoc(doc(db, 'users', uid), {
      fullName: parsed.fullName,
      city: parsed.city,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
  }

  try {
    const contactRef = doc(db, 'users', uid, 'private', 'contact');
    const existing = await getDoc(contactRef);
    if (existing.exists()) {
      await updateDoc(contactRef, {
        phoneNumber: parsed.phoneNumber,
        updatedAt: now,
      });
    } else {
      await setDoc(contactRef, {
        uid,
        phoneNumber: parsed.phoneNumber,
        email: auth.currentUser?.email ?? '',
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${uid}/private/contact`);
  }

  try {
    const custRef = doc(db, 'customers', uid);
    const existingCust = await getDoc(custRef);
    if (existingCust.exists()) {
      await updateDoc(custRef, {
        fullName: parsed.fullName,
        city: parsed.city,
        defaultAddress: parsed.defaultAddress,
        savedAddresses: normalizedAddresses,
        updatedAt: now,
      });
    } else {
      await setDoc(custRef, {
        customerId: uid,
        uid,
        fullName: parsed.fullName,
        city: parsed.city,
        defaultAddress: parsed.defaultAddress,
        savedAddresses: normalizedAddresses,
        createdAt: now,
        updatedAt: now,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `customers/${uid}`);
  }
}

export async function deleteCustomerVehicle(vehicleId: string): Promise<void> {
  const path = `customer_vehicles/${vehicleId}`;
  try {
    await deleteDoc(doc(db, 'customer_vehicles', vehicleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCustomerVehicle(
  vehicleId: string,
  rawInput: unknown,
): Promise<CustomerVehicle> {
  const parsed = vehicleSchema.parse(rawInput);
  const path = `customer_vehicles/${vehicleId}`;
  try {
    await updateDoc(doc(db, 'customer_vehicles', vehicleId), {
      vehicleType: parsed.vehicleType,
      brand: parsed.brand,
      model: parsed.model,
      registrationNumber: parsed.registrationNumber,
      transmissionType: parsed.transmissionType,
      fuelType: parsed.fuelType,
      nickname: parsed.nickname ?? '',
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(doc(db, 'customer_vehicles', vehicleId));
    return updatedSnap.data() as CustomerVehicle;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fetchDriverProfile(uid: string): Promise<DriverProfile | null> {
  const path = `drivers/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'drivers', uid));
    return snap.exists() ? (snap.data() as DriverProfile) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchDriverPrivateInfo(uid: string): Promise<DriverPrivateInfo | null> {
  const path = `drivers/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'drivers', uid, 'private', 'info'));
    return snap.exists() ? (snap.data() as DriverPrivateInfo) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listDriverDocuments(driverId: string): Promise<DriverDocumentRecord[]> {
  const path = 'driver_documents';
  try {
    const q = query(collection(db, path), where('driverId', '==', driverId), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DriverDocumentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function uploadDriverDocument(
  driverId: string,
  file: File,
  rawMetadata: {
    documentType: DriverDocumentType;
    documentNumber?: string;
    issueDate?: string;
    expiryDate?: string;
  },
  onProgress?: (percent: number) => void,
): Promise<DriverDocumentRecord> {
  const metadata = driverDocumentMetadataSchema.parse(rawMetadata);
  const fileCheck = validateKycFile(file, metadata.documentType);
  if (!fileCheck.valid) {
    throw new Error(fileCheck.error || 'Invalid document file.');
  }

  const documentId = generateId('doc');
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80) || 'document';
  const storagePath = `driver_documents/${driverId}/${metadata.documentType}_${Date.now()}_${safeName}`;
  const fileRef = storageRef(storage, storagePath);

  try {
    await new Promise<void>((resolve, reject) => {
      const task = uploadBytesResumable(fileRef, file, {
        contentType: file.type,
      });
      task.on(
        'state_changed',
        (snapshot) => {
          if (onProgress && snapshot.totalBytes > 0) {
            onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          }
        },
        (err) => reject(err),
        () => resolve(),
      );
    });
  } catch (err) {
    const code = (err as { code?: string })?.code ?? '';
    if (
      code === 'storage/unauthorized' ||
      code === 'storage/unknown' ||
      code === 'storage/bucket-not-found' ||
      code === 'storage/project-not-found'
    ) {
      throw new Error(
        'Cloud Storage upload failed. Ensure Firebase Storage is enabled in Firebase Console (Storage -> Get Started) and storage.rules is deployed.',
      );
    }
    throw new Error(err instanceof Error ? err.message : 'Unable to upload document file.');
  }

  const now = serverTimestamp();
  const payload = {
    documentId,
    driverId,
    documentType: metadata.documentType,
    storagePath,
    fileName: file.name.slice(0, 120),
    mimeType: file.type.slice(0, 80),
    ...(metadata.documentNumber ? { documentNumber: metadata.documentNumber } : {}),
    ...(metadata.issueDate ? { issueDate: metadata.issueDate } : {}),
    ...(metadata.expiryDate ? { expiryDate: metadata.expiryDate } : {}),
    verificationStatus: 'pending' as const,
    uploadedAt: now,
  };

  try {
    await setDoc(doc(db, 'driver_documents', documentId), payload);
    const infoRef = doc(db, 'drivers', driverId, 'private', 'info');
    const infoSnap = await getDoc(infoRef);
    if (infoSnap.exists()) {
      await updateDoc(infoRef, {
        documentsReady: true,
        updatedAt: now,
      });
    }
    return { ...payload, uploadedAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `driver_documents/${documentId}`);
  }
}

export async function getDriverDocumentDownloadUrl(storagePath: string): Promise<string> {
  try {
    return await getDownloadURL(storageRef(storage, storagePath));
  } catch (err) {
    throw new Error(
      err instanceof Error
        ? `Could not load document preview: ${err.message}`
        : 'Could not load document preview.',
    );
  }
}

export async function deleteDriverDocument(record: DriverDocumentRecord): Promise<void> {
  const path = `driver_documents/${record.documentId}`;
  try {
    await deleteDoc(doc(db, 'driver_documents', record.documentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  try {
    await deleteObject(storageRef(storage, record.storagePath));
  } catch {
    // Storage file cleanup is best-effort after Firestore record removal
  }
}

export async function submitDriverForVerification(driverId: string): Promise<void> {
  const path = `drivers/${driverId}`;
  try {
    await updateDoc(doc(db, 'drivers', driverId), {
      verificationStatus: 'under_review',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDriverDetails(
  driverId: string,
  updates: {
    fullName: string;
    phoneNumber: string;
    city: string;
    experienceYears: number;
    languages: string[];
    serviceAreas: string[];
    transmissionCapabilities: ('manual' | 'automatic')[];
    licenceNumber: string;
    licenceExpiry: string;
    aadhaarLast4: string;
  },
): Promise<void> {
  const parsed = driverOnboardingSchema.parse(updates);
  const now = serverTimestamp();

  try {
    await updateDoc(doc(db, 'users', driverId), {
      fullName: parsed.fullName,
      city: parsed.city,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${driverId}`);
  }

  try {
    await updateDoc(doc(db, 'drivers', driverId), {
      fullName: parsed.fullName,
      experienceYears: parsed.experienceYears,
      languages: parsed.languages,
      serviceAreas: parsed.serviceAreas,
      transmissionCapabilities: parsed.transmissionCapabilities,
      city: parsed.city,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${driverId}`);
  }

  try {
    await updateDoc(doc(db, 'drivers', driverId, 'private', 'info'), {
      phoneNumber: parsed.phoneNumber,
      licenceNumber: parsed.licenceNumber,
      licenceExpiry: parsed.licenceExpiry,
      aadhaarLast4: parsed.aadhaarLast4,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `drivers/${driverId}/private/info`);
  }
}

export async function checkDriverEligibilityFromServer(
  verificationStatus: DriverProfile['verificationStatus'],
  availabilityStatus: DriverProfile['availabilityStatus'],
): Promise<{ canGoOnline: boolean; canAcceptBookings: boolean; reason?: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    return {
      canGoOnline: false,
      canAcceptBookings: false,
      reason: 'Authentication required.',
    };
  }
  const res = await fetch('/api/drivers/eligibility', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ verificationStatus, availabilityStatus }),
  });
  if (!res.ok) {
    return {
      canGoOnline: verificationStatus === 'verified',
      canAcceptBookings: verificationStatus === 'verified' && availabilityStatus === 'online',
    };
  }
  return (await res.json()) as {
    canGoOnline: boolean;
    canAcceptBookings: boolean;
    reason?: string;
  };
}

export async function updateDriverAvailability(
  uid: string,
  nextStatus: 'online' | 'offline',
): Promise<void> {
  const path = `drivers/${uid}`;
  try {
    await updateDoc(doc(db, 'drivers', uid), {
      availabilityStatus: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateDriverServiceProfile(
  uid: string,
  updates: {
    experienceYears: number;
    languages: string[];
    serviceAreas: string[];
    transmissionCapabilities: ('manual' | 'automatic')[];
  },
): Promise<void> {
  const path = `drivers/${uid}`;
  try {
    await updateDoc(doc(db, 'drivers', uid), {
      experienceYears: updates.experienceYears,
      languages: updates.languages.slice(0, 10),
      serviceAreas: updates.serviceAreas.slice(0, 15),
      transmissionCapabilities: updates.transmissionCapabilities.slice(0, 2),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserNotifications(userId: string): Promise<NotificationRecord[]> {
  const path = 'notifications';
  try {
    const q = query(collection(db, path), where('userId', '==', userId), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as NotificationRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeUserNotifications(
  userId: string,
  onData: (items: NotificationRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'notifications'), where('userId', '==', userId), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as NotificationRecord));
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const path = `notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'notifications', notificationId), {
      read: true,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function searchPickupLocations(queryText: string): Promise<LocationSuggestion[]> {
  try {
    const res = await fetch(`/api/locations/search?q=${encodeURIComponent(queryText)}`);
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: LocationSuggestion[] };
    return json.results ?? [];
  } catch {
    return [];
  }
}

export async function validateTransitionOnServer(input: {
  from: BookingRecord['bookingStatus'];
  to: BookingRecord['bookingStatus'];
  actorRole: UserRole;
  otpVerified?: boolean;
  driverAssigned?: boolean;
  driverVerified?: boolean;
}): Promise<{ allowed: boolean; reason?: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Authentication required.');
  }
  const res = await fetch('/api/bookings/validate-transition', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error('Failed to validate booking transition on server.');
  }
  return (await res.json()) as { allowed: boolean; reason?: string };
}

export async function listCustomerBookings(customerId: string): Promise<BookingRecord[]> {
  const path = 'bookings';
  try {
    const q = query(collection(db, path), where('customerId', '==', customerId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as BookingRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export function subscribeCustomerBookings(
  customerId: string,
  onData: (bookings: BookingRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(collection(db, 'bookings'), where('customerId', '==', customerId), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as BookingRecord);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

export function subscribeDriverBookingRequests(
  driverId: string,
  onData: (requests: BookingRequestRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'booking_requests'),
    where('driverId', '==', driverId),
    limit(25),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as BookingRequestRecord));
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

export function subscribeDriverAssignedBookings(
  driverId: string,
  onData: (bookings: BookingRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'bookings'),
    where('assignedDriverId', '==', driverId),
    limit(20),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as BookingRecord));
    },
    (error) => {
      if (onError) onError(error);
    },
  );
}

export async function publishDriverLocationUpdate(
  driverId: string,
  coords: {
    latitude: number;
    longitude: number;
    accuracy: number;
    heading?: number;
    speed?: number;
  },
  activeBookingId?: string,
): Promise<void> {
  const path = `driver_locations/${driverId}`;
  try {
    await setDoc(doc(db, 'driver_locations', driverId), {
      driverId,
      latitude: coords.latitude,
      longitude: coords.longitude,
      accuracy: coords.accuracy,
      ...(coords.heading !== undefined ? { heading: coords.heading } : {}),
      ...(coords.speed !== undefined ? { speed: coords.speed } : {}),
      sharingEnabled: true,
      ...(activeBookingId ? { activeBookingId } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function stopDriverLocationSharing(driverId: string): Promise<void> {
  const ref = doc(db, 'driver_locations', driverId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) return;
    const prev = snap.data() as DriverLocationRecord;
    await setDoc(ref, {
      driverId,
      latitude: prev.latitude ?? 17.385,
      longitude: prev.longitude ?? 78.4867,
      accuracy: prev.accuracy ?? 100,
      sharingEnabled: false,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Best-effort clear when tracking stops
  }
}

export function subscribeDriverLocation(
  driverId: string,
  onData: (location: DriverLocationRecord | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'driver_locations', driverId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data() as DriverLocationRecord;
      onData(data.sharingEnabled ? data : null);
    },
    (error) => {
      if ((error as { code?: string })?.code === 'permission-denied') {
        onData(null);
        return;
      }
      if (onError) onError(error);
    },
  );
}

export async function fetchEtaFromServer(input: {
  driverLat: number;
  driverLng: number;
  targetLat: number;
  targetLng: number;
}): Promise<{ straightLineKm: number; roadDistanceKm: number; etaMinutes: number } | null> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) return null;
  try {
    const res = await fetch('/api/trips/eta', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(input),
    });
    if (!res.ok) return null;
    return (await res.json()) as {
      straightLineKm: number;
      roadDistanceKm: number;
      etaMinutes: number;
    };
  } catch {
    return null;
  }
}

export async function markDriverEnRoute(
  driver: DriverProfile,
  booking: BookingRecord,
  currentCoords?: { latitude: number; longitude: number },
): Promise<void> {
  const check = await validateTransitionOnServer({
    from: booking.bookingStatus,
    to: 'driver_arriving',
    actorRole: 'driver',
    driverAssigned: true,
    driverVerified: driver.verificationStatus === 'verified',
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Cannot mark driver en route right now.');
  }

  let etaFields: Record<string, unknown> = {};
  if (
    currentCoords &&
    typeof booking.pickupLat === 'number' &&
    typeof booking.pickupLng === 'number'
  ) {
    const eta = await fetchEtaFromServer({
      driverLat: currentCoords.latitude,
      driverLng: currentCoords.longitude,
      targetLat: booking.pickupLat,
      targetLng: booking.pickupLng,
    });
    if (eta) {
      etaFields = {
        driverEtaMinutes: eta.etaMinutes,
        driverDistanceKm: eta.roadDistanceKm,
        lastLocationSyncAtMs: Date.now(),
      };
    }
  }

  const path = `bookings/${booking.bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      bookingStatus: 'driver_arriving',
      driverArrivingAt: serverTimestamp(),
      ...etaFields,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await appendBookingEvent(
    booking.bookingId,
    driver.driverId,
    'driver',
    booking.bookingStatus,
    'driver_arriving',
    `${driver.fullName} started heading to pickup with live GPS sharing.`,
  );

  await createBookingNotification(
    booking.customerId,
    booking.bookingId,
    `Driver Approaching · ${booking.bookingReference}`,
    `${driver.fullName} is on the way to ${booking.pickupAddress}. Open Live Tracking to view real-time ETA.`,
  );
}

export async function markDriverArrived(
  driver: DriverProfile,
  booking: BookingRecord,
): Promise<void> {
  const check = await validateTransitionOnServer({
    from: booking.bookingStatus,
    to: 'arrived',
    actorRole: 'driver',
    driverAssigned: true,
    driverVerified: driver.verificationStatus === 'verified',
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Cannot mark arrival in current booking state.');
  }

  const path = `bookings/${booking.bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      bookingStatus: 'arrived',
      arrivedAt: serverTimestamp(),
      driverEtaMinutes: 0,
      driverDistanceKm: 0,
      lastLocationSyncAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await appendBookingEvent(
    booking.bookingId,
    driver.driverId,
    'driver',
    booking.bookingStatus,
    'arrived',
    `${driver.fullName} arrived at the customer pickup location.`,
  );

  await createBookingNotification(
    booking.customerId,
    booking.bookingId,
    `Driver Arrived · ${booking.bookingReference}`,
    `${driver.fullName} has arrived at ${booking.pickupAddress}.`,
  );
}

export async function syncBookingLiveEta(
  bookingId: string,
  etaMinutes: number,
  distanceKm: number,
): Promise<void> {
  try {
    await updateDoc(doc(db, 'bookings', bookingId), {
      driverEtaMinutes: Math.max(0, Math.min(600, Math.round(etaMinutes))),
      driverDistanceKm: Math.max(0, Math.min(500, Math.round(distanceKm * 10) / 10)),
      lastLocationSyncAtMs: Date.now(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-critical live ETA sync update
  }
}

export async function estimateFareFromServer(input: {
  bookingType: BookingCategory;
  durationHours: number;
  pickupHour24?: number;
  pickupZone?: string;
  pickupAddress?: string;
  isWeekend?: boolean;
  ruleOverride?: Partial<PricingRule>;
  surgeConfig?: {
    surgeEnabled?: boolean;
    peakMorningBonusPercent?: number;
    peakEveningBonusPercent?: number;
    hitecGachibowliBonusPercent?: number;
    maxSurgeMultiplier?: number;
  };
}): Promise<FareEstimateBreakdown> {
  const res = await fetch('/api/pricing/estimate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!res.ok) {
    throw new Error('Unable to compute server fare estimate.');
  }
  const json = (await res.json()) as { estimate: FareEstimateBreakdown };
  return json.estimate;
}

interface MatchDriversApiResponse {
  areaCheck: {
    supported: boolean;
    matchedZone: string;
    city: string;
    coordinates: { lat: number; lng: number };
    reason?: string;
  };
  estimate: FareEstimateBreakdown;
  matchedDrivers: {
    driverId: string;
    fullName: string;
    experienceYears: number;
    averageRating: number;
    totalTrips: number;
    matchedZone: string;
    distanceKm: number;
    estimatedEtaMinutes?: number;
    score: number;
  }[];
  requestExpiresAtMs: number;
  matchingExpiresAtMs: number;
}

async function listVerifiedCandidateDrivers(): Promise<DriverProfile[]> {
  const path = 'drivers';
  try {
    const q = query(
      collection(db, path),
      where('verificationStatus', '==', 'verified'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DriverProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function requestDriverMatchFromServer(payload: {
  city: string;
  bookingType: BookingCategory;
  durationHours: number;
  pickupHour24: number;
  pickupAddress: string;
  pickupCoords?: { lat: number; lng: number };
  vehicleTransmission: TransmissionType;
  excludeDriverIds?: string[];
  preferredDriverId?: string;
  dispatchConfig?: {
    matchingWindowMinutes?: number;
    autoDispatchRadiusKm?: number;
  };
  ruleOverride?: Partial<PricingRule>;
  serviceAreas: ServiceArea[];
  candidates: DriverProfile[];
}): Promise<MatchDriversApiResponse> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Sign in required to match drivers.');
  }
  const res = await fetch('/api/bookings/match-drivers', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  const json = (await res.json()) as MatchDriversApiResponse & {
    error?: { message?: string };
  };
  if (!res.ok) {
    throw new Error(json.error?.message || 'Unable to match drivers for this location.');
  }
  return json;
}

async function createBookingNotification(
  userId: string,
  bookingId: string,
  title: string,
  body: string,
  options?: { category?: NotificationCategory; dedupeKey?: string },
): Promise<void> {
  const notificationId = generateId('ntf');
  try {
    await setDoc(doc(db, 'notifications', notificationId), {
      notificationId,
      userId,
      bookingId,
      title: title.slice(0, 120),
      body: body.slice(0, 400),
      read: false,
      ...(options?.category ? { category: options.category } : {}),
      ...(options?.dedupeKey ? { dedupeKey: options.dedupeKey.slice(0, 128) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Notification creation must not abort primary booking mutations
  }
}

async function appendBookingEvent(
  bookingId: string,
  actorUid: string,
  actorRole: UserRole,
  fromStatus: string,
  toStatus: string,
  note?: string,
): Promise<void> {
  const eventId = generateId('evt');
  try {
    await setDoc(doc(db, 'bookings', bookingId, 'events', eventId), {
      eventId,
      bookingId,
      actorUid,
      actorRole,
      fromStatus,
      toStatus,
      ...(note ? { note: note.slice(0, 300) } : {}),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Event logging failure should not block completed booking operations
  }
}

export async function createAndDispatchBooking(
  customerId: string,
  vehicle: CustomerVehicle,
  rawDraft: unknown,
  activeServiceAreas: ServiceArea[],
  activePricingRule?: PricingRule,
): Promise<{
  booking: BookingRecord;
  estimate: FareEstimateBreakdown;
  matchedDriversCount: number;
  matchedZone: string;
}> {
  const draft = bookingDraftSchema.parse(rawDraft);
  const hour24 = Number(draft.pickupTime.split(':')[0] || '10');
  const [candidates, sysCfg] = await Promise.all([
    listVerifiedCandidateDrivers(),
    fetchSystemSettings().catch(() => DEFAULT_SYSTEM_SETTINGS),
  ]);

  const matchResult = await requestDriverMatchFromServer({
    city: 'Hyderabad',
    bookingType: draft.bookingType,
    durationHours: draft.estimatedDurationHours,
    pickupHour24: Number.isNaN(hour24) ? 10 : hour24,
    pickupAddress: draft.pickupAddress,
    pickupCoords:
      draft.pickupLat !== undefined && draft.pickupLng !== undefined
        ? { lat: draft.pickupLat, lng: draft.pickupLng }
        : undefined,
    vehicleTransmission: vehicle.transmissionType,
    preferredDriverId: draft.preferredDriverId,
    dispatchConfig: {
      matchingWindowMinutes: sysCfg.matchingWindowMinutes,
      autoDispatchRadiusKm: sysCfg.autoDispatchRadiusKm,
    },
    ruleOverride: activePricingRule,
    serviceAreas: activeServiceAreas,
    candidates,
  });

  const bookingId = generateId('bkg');
  const bookingReference = `SRT-${Math.floor(100000 + Math.random() * 900000)}`;
  const now = serverTimestamp();
  const initialStatus = matchResult.matchedDrivers.length > 0 ? ('matching' as const) : ('requested' as const);

  const payload = {
    bookingId,
    bookingReference,
    customerId,
    vehicleId: vehicle.vehicleId,
    vehicleSummary: `${vehicle.brand} ${vehicle.model} (${vehicle.registrationNumber})`.slice(0, 120),
    vehicleTransmission: vehicle.transmissionType,
    bookingType: draft.bookingType,
    city: (matchResult.areaCheck.city || 'Hyderabad').slice(0, 64),
    pickupAddress: draft.pickupAddress.slice(0, 300),
    pickupArea: (draft.pickupArea || matchResult.areaCheck.matchedZone || 'Hyderabad').slice(0, 80),
    pickupLat: matchResult.areaCheck.coordinates.lat,
    pickupLng: matchResult.areaCheck.coordinates.lng,
    ...(draft.destinationAddress ? { destinationAddress: draft.destinationAddress } : {}),
    ...(draft.destinationLat !== undefined ? { destinationLat: draft.destinationLat } : {}),
    ...(draft.destinationLng !== undefined ? { destinationLng: draft.destinationLng } : {}),
    bookingDate: draft.bookingDate,
    pickupTime: draft.pickupTime,
    estimatedDurationHours: draft.estimatedDurationHours,
    estimatedFare: matchResult.estimate.totalEstimatedFareInr,
    driverEstimatedEarnings: matchResult.estimate.driverEstimatedEarningsInr,
    bookingStatus: initialStatus,
    paymentStatus: 'pending' as const,
    matchingExpiresAtMs: matchResult.matchingExpiresAtMs,
    ...(draft.specialInstructions ? { specialInstructions: draft.specialInstructions } : {}),
    ...(draft.preferredDriverId ? { preferredDriverId: draft.preferredDriverId } : {}),
    ...(draft.preferredDriverName ? { preferredDriverName: draft.preferredDriverName } : {}),
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'bookings', bookingId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `bookings/${bookingId}`);
  }

  await appendBookingEvent(
    bookingId,
    customerId,
    'customer',
    'created',
    initialStatus,
    matchResult.matchedDrivers.length > 0
      ? `Dispatched to ${matchResult.matchedDrivers.length} verified online driver(s) near ${matchResult.areaCheck.matchedZone}.`
      : 'No eligible online drivers right now. Saved as requested for retry or manual dispatch.',
  );

  for (const matched of matchResult.matchedDrivers) {
    const requestId = `${bookingId}_${matched.driverId}`;
    try {
      await setDoc(doc(db, 'booking_requests', requestId), {
        requestId,
        bookingId,
        customerId,
        driverId: matched.driverId,
        requestStatus: 'pending',
        bookingReference,
        bookingType: draft.bookingType,
        pickupAddress: draft.pickupAddress,
        pickupArea: draft.pickupArea || matchResult.areaCheck.matchedZone,
        ...(draft.destinationAddress ? { destinationAddress: draft.destinationAddress } : {}),
        vehicleSummary: payload.vehicleSummary,
        vehicleTransmission: vehicle.transmissionType,
        bookingDate: draft.bookingDate,
        pickupTime: draft.pickupTime,
        estimatedDurationHours: draft.estimatedDurationHours,
        estimatedFare: matchResult.estimate.totalEstimatedFareInr,
        driverEstimatedEarnings: matchResult.estimate.driverEstimatedEarningsInr,
        distanceKm: matched.distanceKm,
        sentAt: serverTimestamp(),
        expiresAtMs: matchResult.requestExpiresAtMs,
      });
      await createBookingNotification(
        matched.driverId,
        bookingId,
        `New Request · ${bookingReference}`,
        `${payload.vehicleSummary} · ${draft.pickupAddress} (${draft.estimatedDurationHours}h, Est. Payout ₹${matchResult.estimate.driverEstimatedEarningsInr}).`,
      );
    } catch {
      // Continue dispatching to remaining matched drivers
    }
  }

  return {
    booking: {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    estimate: matchResult.estimate,
    matchedDriversCount: matchResult.matchedDrivers.length,
    matchedZone: matchResult.areaCheck.matchedZone,
  };
}

export async function listBookingRequestsForCustomer(
  customerId: string,
  bookingId: string,
): Promise<BookingRequestRecord[]> {
  const path = 'booking_requests';
  try {
    const q = query(collection(db, path), where('customerId', '==', customerId), limit(50));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as BookingRequestRecord)
      .filter((r) => r.bookingId === bookingId);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listBookingEvents(bookingId: string): Promise<BookingEventRecord[]> {
  const path = `bookings/${bookingId}/events`;
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    return snap.docs.map((d) => d.data() as BookingEventRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function retryBookingMatching(
  booking: BookingRecord,
  vehicleTransmission: TransmissionType,
  activeServiceAreas: ServiceArea[],
  activePricingRule?: PricingRule,
): Promise<{ matchedDriversCount: number; message: string }> {
  const existingRequests = await listBookingRequestsForCustomer(
    booking.customerId,
    booking.bookingId,
  );
  const rejectedDriverIds = existingRequests
    .filter((r) => r.requestStatus === 'rejected')
    .map((r) => r.driverId);

  const [candidates, sysCfg] = await Promise.all([
    listVerifiedCandidateDrivers(),
    fetchSystemSettings().catch(() => DEFAULT_SYSTEM_SETTINGS),
  ]);
  const hour24 = Number(booking.pickupTime.split(':')[0] || '10');
  const matchResult = await requestDriverMatchFromServer({
    city: booking.city || 'Hyderabad',
    bookingType: booking.bookingType,
    durationHours: booking.estimatedDurationHours,
    pickupHour24: Number.isNaN(hour24) ? 10 : hour24,
    pickupAddress: booking.pickupAddress,
    pickupCoords:
      booking.pickupLat !== undefined && booking.pickupLng !== undefined
        ? { lat: booking.pickupLat, lng: booking.pickupLng }
        : undefined,
    vehicleTransmission,
    excludeDriverIds: rejectedDriverIds,
    preferredDriverId: booking.preferredDriverId,
    dispatchConfig: {
      matchingWindowMinutes: sysCfg.matchingWindowMinutes,
      autoDispatchRadiusKm: sysCfg.autoDispatchRadiusKm,
    },
    ruleOverride: activePricingRule,
    serviceAreas: activeServiceAreas,
    candidates,
  });

  if (booking.bookingStatus === 'requested') {
    const check = await validateTransitionOnServer({
      from: 'requested',
      to: 'matching',
      actorRole: 'customer',
    });
    if (!check.allowed) {
      throw new Error(check.reason || 'Transition not allowed.');
    }
  }

  const nextStatus = matchResult.matchedDrivers.length > 0 ? 'matching' : booking.bookingStatus;
  if (nextStatus === 'matching') {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      bookingStatus: 'matching',
      matchingExpiresAtMs: matchResult.matchingExpiresAtMs,
      updatedAt: serverTimestamp(),
    });
  }

  let dispatched = 0;
  for (const matched of matchResult.matchedDrivers) {
    const requestId = `${booking.bookingId}_${matched.driverId}`;
    const existing = existingRequests.find((r) => r.requestId === requestId);
    try {
      if (!existing) {
        await setDoc(doc(db, 'booking_requests', requestId), {
          requestId,
          bookingId: booking.bookingId,
          customerId: booking.customerId,
          driverId: matched.driverId,
          requestStatus: 'pending',
          bookingReference: booking.bookingReference,
          bookingType: booking.bookingType,
          pickupAddress: booking.pickupAddress,
          ...(booking.pickupArea ? { pickupArea: booking.pickupArea } : {}),
          ...(booking.destinationAddress ? { destinationAddress: booking.destinationAddress } : {}),
          vehicleSummary: booking.vehicleSummary,
          vehicleTransmission,
          bookingDate: booking.bookingDate,
          pickupTime: booking.pickupTime,
          estimatedDurationHours: booking.estimatedDurationHours,
          estimatedFare: booking.estimatedFare,
          driverEstimatedEarnings:
            booking.driverEstimatedEarnings ?? matchResult.estimate.driverEstimatedEarningsInr,
          distanceKm: matched.distanceKm,
          sentAt: serverTimestamp(),
          expiresAtMs: matchResult.requestExpiresAtMs,
        });
        dispatched += 1;
      } else if (existing.requestStatus === 'expired' || existing.requestStatus === 'pending') {
        await updateDoc(doc(db, 'booking_requests', requestId), {
          requestStatus: 'pending',
          expiresAtMs: matchResult.requestExpiresAtMs,
        });
        dispatched += 1;
      }

      await createBookingNotification(
        matched.driverId,
        booking.bookingId,
        `Re-Dispatched · ${booking.bookingReference}`,
        `${booking.vehicleSummary} · ${booking.pickupAddress}`,
      );
    } catch {
      // Continue dispatching remaining candidates
    }
  }

  if (dispatched > 0) {
    await appendBookingEvent(
      booking.bookingId,
      booking.customerId,
      'customer',
      booking.bookingStatus,
      'matching',
      `Retried dispatch to ${dispatched} verified online driver(s).`,
    );
  }

  return {
    matchedDriversCount: dispatched,
    message:
      dispatched > 0
        ? `Sent fresh dispatch offers to ${dispatched} online verified driver(s).`
        : 'No new eligible online drivers are currently available in your zone.',
  };
}

export async function expireCustomerBooking(booking: BookingRecord): Promise<void> {
  if (booking.bookingStatus !== 'requested' && booking.bookingStatus !== 'matching') return;
  const check = await validateTransitionOnServer({
    from: booking.bookingStatus,
    to: 'expired',
    actorRole: 'customer',
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Booking cannot be marked expired.');
  }

  await updateDoc(doc(db, 'bookings', booking.bookingId), {
    bookingStatus: 'expired',
    updatedAt: serverTimestamp(),
  });
  await appendBookingEvent(
    booking.bookingId,
    booking.customerId,
    'customer',
    booking.bookingStatus,
    'expired',
    'No driver accepted before matching window expired.',
  );

  const reqs = await listBookingRequestsForCustomer(booking.customerId, booking.bookingId);
  for (const r of reqs) {
    if (r.requestStatus === 'pending') {
      try {
        await updateDoc(doc(db, 'booking_requests', r.requestId), {
          requestStatus: 'expired',
          respondedAt: serverTimestamp(),
        });
      } catch {
        // Ignore individual stale offer cleanup failure
      }
    }
  }
}

export async function acceptBookingRequest(
  driver: DriverProfile,
  request: BookingRequestRecord,
): Promise<void> {
  if (driver.verificationStatus !== 'verified') {
    throw new Error('Only verified drivers can accept bookings.');
  }
  if (Date.now() > request.expiresAtMs) {
    try {
      await updateDoc(doc(db, 'booking_requests', request.requestId), {
        requestStatus: 'expired',
        respondedAt: serverTimestamp(),
      });
    } catch {
      // ignore
    }
    throw new Error('This booking request has expired.');
  }

  const check = await validateTransitionOnServer({
    from: 'matching',
    to: 'accepted',
    actorRole: 'driver',
    driverVerified: driver.verificationStatus === 'verified',
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Transition rejected by server.');
  }

  const bookingRef = doc(db, 'bookings', request.bookingId);
  const requestRef = doc(db, 'booking_requests', request.requestId);
  const driverRef = doc(db, 'drivers', driver.driverId);

  await runTransaction(db, async (tx) => {
    const [drvSnap, reqSnap, bkgSnap] = await Promise.all([
      tx.get(driverRef),
      tx.get(requestRef),
      tx.get(bookingRef),
    ]);

    if (!drvSnap.exists()) throw new Error('Driver record not found.');
    const drvData = drvSnap.data() as DriverProfile;
    if (drvData.verificationStatus !== 'verified') {
      throw new Error('Unverified drivers cannot accept bookings.');
    }
    if (drvData.availabilityStatus !== 'online') {
      throw new Error('Switch duty status to Online before accepting a booking.');
    }

    if (!reqSnap.exists()) throw new Error('Booking request no longer exists.');
    const reqData = reqSnap.data() as BookingRequestRecord;
    if (reqData.driverId !== driver.driverId) {
      throw new Error('Request does not belong to this driver.');
    }
    if (reqData.requestStatus !== 'pending') {
      throw new Error(`Request is already ${reqData.requestStatus}.`);
    }
    if (Date.now() > reqData.expiresAtMs) {
      throw new Error('This booking request has expired.');
    }

    if (!bkgSnap.exists()) throw new Error('Booking not found.');
    const bkgData = bkgSnap.data() as BookingRecord;
    if (bkgData.assignedDriverId || (bkgData.bookingStatus !== 'matching' && bkgData.bookingStatus !== 'requested')) {
      throw new Error('This booking was already accepted by another driver.');
    }

    tx.update(bookingRef, {
      bookingStatus: 'accepted',
      assignedDriverId: driver.driverId,
      assignedDriverName: drvData.fullName,
      acceptedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    tx.update(requestRef, {
      requestStatus: 'accepted',
      respondedAt: serverTimestamp(),
    });

    tx.update(driverRef, {
      availabilityStatus: 'busy',
      updatedAt: serverTimestamp(),
    });
  });

  await appendBookingEvent(
    request.bookingId,
    driver.driverId,
    'driver',
    'matching',
    'accepted',
    `Accepted atomically by verified driver ${driver.fullName}.`,
  );

  await createBookingNotification(
    request.customerId,
    request.bookingId,
    `Driver Assigned · ${request.bookingReference}`,
    `${driver.fullName} accepted your ${request.vehicleSummary} booking for ${request.bookingDate} at ${request.pickupTime}.`,
  );
}

export async function rejectBookingRequest(request: BookingRequestRecord): Promise<void> {
  const path = `booking_requests/${request.requestId}`;
  try {
    await updateDoc(doc(db, 'booking_requests', request.requestId), {
      requestStatus: 'rejected',
      respondedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await appendBookingEvent(
    request.bookingId,
    request.driverId,
    'driver',
    'matching',
    'matching',
    'Driver declined dispatch offer; booking remains eligible for other verified drivers.',
  );

  await createBookingNotification(
    request.customerId,
    request.bookingId,
    `Finding Another Chauffeur · ${request.bookingReference}`,
    'A nearby chauffeur could not take this slot. Your booking remains active for automatic re-dispatch — tap Retry Match anytime for an instant search.',
    {
      category: 'trip',
      dedupeKey: `declined_${request.bookingId}_${request.driverId}`,
    },
  );
}

export async function expireDriverRequest(request: BookingRequestRecord): Promise<void> {
  if (request.requestStatus !== 'pending') return;
  try {
    await updateDoc(doc(db, 'booking_requests', request.requestId), {
      requestStatus: 'expired',
      respondedAt: serverTimestamp(),
    });
  } catch {
    // Ignore already-closed request errors
  }
}

export async function driverReleaseAcceptedBooking(
  driver: DriverProfile,
  booking: BookingRecord,
  reason: string,
): Promise<void> {
  const check = await validateTransitionOnServer({
    from: booking.bookingStatus,
    to: 'matching',
    actorRole: 'driver',
    driverAssigned: true,
    driverVerified: driver.verificationStatus === 'verified',
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Cannot release booking in current state.');
  }

  const bookingRef = doc(db, 'bookings', booking.bookingId);
  const driverRef = doc(db, 'drivers', driver.driverId);

  await runTransaction(db, async (tx) => {
    const bSnap = await tx.get(bookingRef);
    if (!bSnap.exists()) throw new Error('Booking not found.');
    const bData = bSnap.data() as BookingRecord;
    if (bData.assignedDriverId !== driver.driverId || bData.bookingStatus !== 'accepted') {
      throw new Error('Booking can no longer be released.');
    }

    tx.update(bookingRef, {
      bookingStatus: 'matching',
      assignedDriverId: deleteField(),
      assignedDriverName: deleteField(),
      cancellationReason: reason.trim().slice(0, 300) || 'Driver released booking before pickup',
      updatedAt: serverTimestamp(),
    });

    tx.update(driverRef, {
      availabilityStatus: 'online',
      updatedAt: serverTimestamp(),
    });
  });

  await stopDriverLocationSharing(driver.driverId);

  await appendBookingEvent(
    booking.bookingId,
    driver.driverId,
    'driver',
    'accepted',
    'matching',
    `Driver ${driver.fullName} cancelled assignment: ${reason || 'Unavailable'}`,
  );

  await createBookingNotification(
    booking.customerId,
    booking.bookingId,
    `Driver Re-Matching · ${booking.bookingReference}`,
    `${driver.fullName} had to cancel before pickup. Your booking is open for re-matching—tap Retry Match in My Trips.`,
  );
}

export async function getCancellationPreviewFromServer(
  bookingType: BookingCategory,
  bookingStatus: string,
  cancellationFeeInr?: number,
): Promise<{ cancellationFeeInr: number; policyNote: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    return {
      cancellationFeeInr: 0,
      policyNote: 'Free cancellation while awaiting driver dispatch.',
    };
  }
  const res = await fetch('/api/bookings/cancellation-preview', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ bookingType, bookingStatus, cancellationFeeInr }),
  });
  if (!res.ok) {
    return {
      cancellationFeeInr: 0,
      policyNote: 'Standard DriveMithra cancellation terms apply.',
    };
  }
  return (await res.json()) as { cancellationFeeInr: number; policyNote: string };
}

export async function rescheduleCustomerBooking(
  booking: BookingRecord,
  newBookingDate: string,
  newPickupTime: string,
): Promise<void> {
  const eligibility = evaluateRescheduleEligibility(booking);
  if (!eligibility.allowed) {
    throw new Error(
      eligibility.reason || 'Only upcoming bookings at least 2 hours before pickup can be rescheduled.',
    );
  }
  const cleanDate = newBookingDate.trim();
  const cleanTime = newPickupTime.trim();
  const slotError = validateRescheduleSlot(cleanDate, cleanTime);
  if (slotError) {
    throw new Error(slotError);
  }

  const path = `bookings/${booking.bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      bookingDate: cleanDate,
      pickupTime: cleanTime,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await appendBookingEvent(
    booking.bookingId,
    booking.customerId,
    'customer',
    booking.bookingStatus,
    booking.bookingStatus,
    `Customer rescheduled booking from ${booking.bookingDate} ${booking.pickupTime} to ${cleanDate} ${cleanTime}.`,
  );

  if (booking.assignedDriverId) {
    await createBookingNotification(
      booking.assignedDriverId,
      booking.bookingId,
      `Booking Rescheduled · ${booking.bookingReference}`,
      `Customer updated pickup time to ${cleanDate} at ${cleanTime}.`,
    );
  }
}

export async function cancelCustomerBooking(
  booking: BookingRecord,
  reason: string,
  cancellationFeeInr = 0,
): Promise<void> {
  const check = await validateTransitionOnServer({
    from: booking.bookingStatus,
    to: 'cancelled',
    actorRole: 'customer',
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Booking cannot be cancelled in its current status.');
  }

  const path = `bookings/${booking.bookingId}`;
  const cleanReason = reason.trim().slice(0, 300) || 'Cancelled by customer';
  try {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      bookingStatus: 'cancelled',
      cancellationReason: cleanReason,
      cancellationFeeInr,
      cancelledAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await appendBookingEvent(
    booking.bookingId,
    booking.customerId,
    'customer',
    booking.bookingStatus,
    'cancelled',
    `${cleanReason}${cancellationFeeInr > 0 ? ` (Cancellation fee ₹${cancellationFeeInr})` : ' (Free cancellation)'}`,
  );

  const reqs = await listBookingRequestsForCustomer(booking.customerId, booking.bookingId);
  for (const r of reqs) {
    if (r.requestStatus === 'pending') {
      try {
        await updateDoc(doc(db, 'booking_requests', r.requestId), {
          requestStatus: 'cancelled',
          respondedAt: serverTimestamp(),
        });
      } catch {
        // ignore
      }
    }
  }

  if (booking.assignedDriverId) {
    await createBookingNotification(
      booking.assignedDriverId,
      booking.bookingId,
      `Booking Cancelled · ${booking.bookingReference}`,
      `Customer cancelled ${booking.vehicleSummary}. Switch your status back to Online when ready for new requests.`,
    );
  }
}

export async function listPricingRules(): Promise<PricingRule[]> {
  const path = 'pricing_rules';
  try {
    const snap = await getDocs(query(collection(db, path), limit(20)));
    if (snap.empty) {
      return HYDERABAD_DEFAULT_PRICING;
    }
    return snap.docs.map((d) => d.data() as PricingRule);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listServiceAreas(): Promise<ServiceArea[]> {
  const path = 'service_areas';
  try {
    const snap = await getDocs(query(collection(db, path), limit(30)));
    if (snap.empty) {
      return HYDERABAD_DEFAULT_ZONES;
    }
    return snap.docs.map((d) => d.data() as ServiceArea);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

// =========================================================================
// ADMIN OPERATIONS (Enforced by firestore.rules isAdmin())
// =========================================================================

export async function writeAdminAuditLog(
  action: string,
  targetCollection: string,
  targetId: string,
  summary: string,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) return;
  const logId = generateId('aud');
  try {
    await setDoc(doc(db, 'admin_audit_logs', logId), {
      logId,
      actorUid: actor.uid,
      actorEmail: actor.email ?? 'admin@drivemithra.in',
      action: action.slice(0, 80),
      targetCollection: targetCollection.slice(0, 64),
      targetId: targetId.slice(0, 128),
      summary: summary.slice(0, 300),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admin_audit_logs/${logId}`);
  }
}

export async function adminSeedHyderabadDefaults(): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();

  for (const rule of HYDERABAD_DEFAULT_PRICING) {
    batch.set(doc(db, 'pricing_rules', rule.ruleId), {
      ...rule,
      updatedAt: now,
    });
  }
  for (const zone of HYDERABAD_DEFAULT_ZONES) {
    batch.set(doc(db, 'service_areas', zone.areaId), {
      ...zone,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
    await writeAdminAuditLog(
      'SEED_LAUNCH_DEFAULTS',
      'pricing_rules',
      'hyderabad',
      'Initialized Hyderabad pricing rules and service zones.',
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'pricing_rules');
  }
}

export async function adminListUsers(): Promise<UserProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'users'), limit(50)));
    return snap.docs.map((d) => d.data() as UserProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'users');
  }
}

export async function adminListDrivers(): Promise<DriverProfile[]> {
  try {
    const snap = await getDocs(query(collection(db, 'drivers'), limit(50)));
    return snap.docs.map((d) => d.data() as DriverProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'drivers');
  }
}

export async function adminListBookings(): Promise<BookingRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'bookings'), limit(50)));
    return snap.docs.map((d) => d.data() as BookingRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'bookings');
  }
}

export async function adminGetCollectionCount(
  collectionName: 'users' | 'drivers' | 'bookings' | 'payments',
): Promise<number> {
  try {
    const snap = await getCountFromServer(collection(db, collectionName));
    return snap.data().count;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, collectionName);
  }
}

export async function adminListAuditLogs(): Promise<AdminAuditLog[]> {
  try {
    const snap = await getDocs(
      query(collection(db, 'admin_audit_logs'), orderBy('createdAt', 'desc'), limit(40)),
    );
    return snap.docs.map((d) => d.data() as AdminAuditLog);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admin_audit_logs');
  }
}

export async function adminListStaffAccess(): Promise<
  import('../types/domain').StaffAccessRecord[]
> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(100)));
    return snap.docs.map((d) => {
      const data = d.data() as import('../types/domain').StaffAccessRecord;
      return { ...data, uid: data.uid || d.id };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function adminSaveStaffAccess(input: {
  uid: string;
  email: string;
  displayName: string;
  active: boolean;
  allowedWorkspaces: import('../types/domain').PrivilegedWorkspaceId[];
  permissions: import('../types/domain').StaffPermission[];
  notes?: string;
  isEdit?: boolean;
}): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Sign in as Super Admin to manage staff access.');
  const cleanUid = input.uid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error('Enter a valid Firebase User UID (letters, numbers, "_" or "-").');
  }
  const ref = doc(db, 'admins', cleanUid);
  const now = serverTimestamp();
  try {
    const existing = await getDoc(ref);
    const payload = {
      uid: cleanUid,
      email: input.email.trim().slice(0, 160),
      displayName: input.displayName.trim().slice(0, 100),
      role: 'staff' as const,
      active: Boolean(input.active),
      allowedWorkspaces: Array.from(new Set(input.allowedWorkspaces)).slice(0, 4),
      permissions: Array.from(new Set(input.permissions)).slice(0, 20),
      grantedBy: actor.uid,
      notes: (input.notes ?? '').trim().slice(0, 300),
      grantedAt: existing.exists() ? (existing.data().grantedAt ?? now) : now,
      updatedAt: now,
    };
    await setDoc(ref, payload);
    await writeAdminAuditLog(
      existing.exists() || input.isEdit ? 'STAFF_ACCESS_UPDATED' : 'STAFF_ACCESS_GRANTED',
      'admins',
      cleanUid,
      `${existing.exists() || input.isEdit ? 'Updated' : 'Granted'} staff access (${payload.active ? 'active' : 'suspended'}) for ${payload.email || cleanUid}: workspaces [${payload.allowedWorkspaces.join(', ')}].`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `admins/${cleanUid}`);
  }
}

export async function adminRevokeStaffAccess(uid: string, emailHint?: string): Promise<void> {
  const cleanUid = uid.trim();
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(cleanUid)) {
    throw new Error('Invalid staff UID.');
  }
  try {
    await deleteDoc(doc(db, 'admins', cleanUid));
    await writeAdminAuditLog(
      'STAFF_ACCESS_REVOKED',
      'admins',
      cleanUid,
      `Revoked privileged staff access for ${emailHint || cleanUid}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${cleanUid}`);
  }
}

export async function adminSendNotification(
  userId: string,
  title: string,
  body: string,
): Promise<void> {
  const notificationId = generateId('ntf');
  try {
    await setDoc(doc(db, 'notifications', notificationId), {
      notificationId,
      userId,
      title: title.slice(0, 120),
      body: body.slice(0, 400),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch {
    // Notification creation should not fail primary admin mutations
  }
}

export async function adminReviewDriverDocument(
  documentId: string,
  driverId: string,
  status: DriverDocumentStatus,
  rejectionReason?: string,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required.');
  const path = `driver_documents/${documentId}`;
  try {
    await updateDoc(doc(db, 'driver_documents', documentId), {
      verificationStatus: status,
      reviewedBy: actor.uid,
      reviewedAt: serverTimestamp(),
      ...(status === 'rejected' && rejectionReason
        ? { rejectionReason: rejectionReason.trim().slice(0, 300) }
        : {}),
    });
    await writeAdminAuditLog(
      `DOC_${status.toUpperCase()}`,
      'driver_documents',
      documentId,
      `Marked driver document (${documentId}) as ${status}${rejectionReason ? `: ${rejectionReason}` : ''}.`,
    );
    await adminSendNotification(
      driverId,
      status === 'verified' ? 'KYC Document Approved' : 'KYC Document Needs Attention',
      status === 'verified'
        ? 'One of your submitted KYC documents has been verified by DriveMithra Operations.'
        : `Document marked ${status}${rejectionReason ? `: ${rejectionReason}` : '. Please re-upload a clear copy.'}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdateDriverVerification(
  driverId: string,
  status: DriverVerificationStatus,
  rejectionReason?: string,
): Promise<void> {
  const path = `drivers/${driverId}`;
  try {
    await updateDoc(doc(db, 'drivers', driverId), {
      verificationStatus: status,
      ...(status === 'rejected' && rejectionReason
        ? { rejectionReason: rejectionReason.trim().slice(0, 300) }
        : {}),
      ...(status === 'suspended'
        ? { availabilityStatus: 'suspended' }
        : status === 'verified'
          ? { availabilityStatus: 'offline' }
          : {}),
      updatedAt: serverTimestamp(),
    });

    const userRef = doc(db, 'users', driverId);
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      await updateDoc(userRef, {
        accountStatus:
          status === 'verified'
            ? 'active'
            : status === 'suspended'
              ? 'suspended'
              : 'pending_verification',
        updatedAt: serverTimestamp(),
      });
    }

    await writeAdminAuditLog(
      `DRIVER_${status.toUpperCase()}`,
      'drivers',
      driverId,
      `Set driver verification status to ${status}${rejectionReason ? `: ${rejectionReason}` : ''}.`,
    );

    const notifTitle =
      status === 'verified'
        ? 'Chauffeur Verification Approved'
        : status === 'rejected'
          ? 'Driver Application Rejected'
          : status === 'suspended'
            ? 'Driver Account Suspended'
            : 'Application Status Updated';
    const notifBody =
      status === 'verified'
        ? 'Your Driving Licence and KYC are verified. You can now switch your duty status to Online in DriveMithra Partner.'
        : rejectionReason
          ? `Status updated to ${status}: ${rejectionReason}`
          : `Your verification status is now ${status.replace('_', ' ')}.`;

    await adminSendNotification(driverId, notifTitle, notifBody);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminUpdatePricingRule(
  rule: PricingRule,
  rawUpdates: unknown,
): Promise<void> {
  const parsed = pricingRuleUpdateSchema.parse(rawUpdates);
  const path = `pricing_rules/${rule.ruleId}`;
  try {
    await setDoc(doc(db, 'pricing_rules', rule.ruleId), {
      ...rule,
      ...parsed,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      'UPDATE_PRICING_RULE',
      'pricing_rules',
      rule.ruleId,
      `Updated ${rule.label}: base ₹${parsed.baseFareInr}, hourly ₹${parsed.hourlyRateInr}, commission ${parsed.commissionPercent}%.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminToggleServiceArea(area: ServiceArea): Promise<void> {
  const path = `service_areas/${area.areaId}`;
  try {
    await setDoc(doc(db, 'service_areas', area.areaId), {
      ...area,
      active: !area.active,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      'TOGGLE_SERVICE_AREA',
      'service_areas',
      area.areaId,
      `${!area.active ? 'Enabled' : 'Disabled'} zone ${area.zoneName} (${area.city}).`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminManualAssignDriver(
  booking: BookingRecord,
  driver: DriverProfile,
  reason: string,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required.');
  if (driver.verificationStatus !== 'verified') {
    throw new Error('Only verified drivers can be manually assigned to a booking.');
  }

  const check = await validateTransitionOnServer({
    from: booking.bookingStatus,
    to: 'accepted',
    actorRole: 'admin',
    driverVerified: true,
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Booking cannot be manually assigned in current status.');
  }

  const path = `bookings/${booking.bookingId}`;
  const cleanReason = reason.trim().slice(0, 300) || 'Assigned manually by DriveMithra Operations';
  try {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      bookingStatus: 'accepted',
      assignedDriverId: driver.driverId,
      assignedDriverName: driver.fullName,
      acceptedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await appendBookingEvent(
    booking.bookingId,
    actor.uid,
    'admin',
    booking.bookingStatus,
    'accepted',
    `Manual assignment to ${driver.fullName}: ${cleanReason}`,
  );

  await writeAdminAuditLog(
    'MANUAL_DRIVER_ASSIGNMENT',
    'bookings',
    booking.bookingId,
    `Assigned ${driver.fullName} to ${booking.bookingReference}: ${cleanReason}`,
  );

  await Promise.all([
    createBookingNotification(
      booking.customerId,
      booking.bookingId,
      `Driver Assigned · ${booking.bookingReference}`,
      `Operations assigned verified chauffeur ${driver.fullName} for your ${booking.vehicleSummary} trip.`,
    ),
    createBookingNotification(
      driver.driverId,
      booking.bookingId,
      `Assigned by Operations · ${booking.bookingReference}`,
      `${booking.vehicleSummary} · ${booking.pickupAddress} on ${booking.bookingDate} at ${booking.pickupTime}.`,
    ),
  ]);
}

// =========================================================================
// PHASE 5: OTP HANDOVER, TRIP START & COMPLETION, FAMILY SHARE, SOS & SUPPORT
// =========================================================================

export async function generateAndSaveBookingOtp(
  booking: BookingRecord,
): Promise<BookingOtpPrivateRecord> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in required to generate Pickup OTP.');

  const res = await fetch('/api/trips/otp/generate', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ bookingId: booking.bookingId }),
  });
  const json = (await res.json()) as {
    otp?: string;
    pickupOtpHash?: string;
    otpSalt?: string;
    otpExpiresAtMs?: number;
    otpChallengeSignature?: string;
    error?: { message?: string };
  };
  if (
    !res.ok ||
    !json.otp ||
    !json.pickupOtpHash ||
    !json.otpSalt ||
    !json.otpExpiresAtMs ||
    !json.otpChallengeSignature
  ) {
    throw new Error(json.error?.message || 'Unable to generate secure Pickup OTP.');
  }

  const bookingPath = `bookings/${booking.bookingId}`;
  try {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      pickupOtpHash: json.pickupOtpHash,
      otpSalt: json.otpSalt,
      otpExpiresAtMs: json.otpExpiresAtMs,
      otpChallengeSignature: json.otpChallengeSignature,
      otpAttempts: 0,
      otpVerified: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, bookingPath);
  }

  const privatePath = `bookings/${booking.bookingId}/private/otp`;
  try {
    await setDoc(doc(db, 'bookings', booking.bookingId, 'private', 'otp'), {
      otp: json.otp,
      otpExpiresAtMs: json.otpExpiresAtMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, privatePath);
  }

  return {
    otp: json.otp,
    otpExpiresAtMs: json.otpExpiresAtMs,
  };
}

export async function fetchCustomerBookingOtp(
  bookingId: string,
): Promise<BookingOtpPrivateRecord | null> {
  const path = `bookings/${bookingId}/private/otp`;
  try {
    const snap = await getDoc(doc(db, 'bookings', bookingId, 'private', 'otp'));
    return snap.exists() ? (snap.data() as BookingOtpPrivateRecord) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function confirmCustomerVehicleHandover(
  booking: BookingRecord,
  checklist: VehicleHandoverChecklist,
  notes?: string,
): Promise<void> {
  const path = `bookings/${booking.bookingId}`;
  const cleanNotes = (notes ?? '').trim().slice(0, 300);
  try {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      handoverConfirmedByCustomer: true,
      handoverChecklist: checklist,
      ...(cleanNotes ? { handoverNotes: cleanNotes } : {}),
      handoverConfirmedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await appendBookingEvent(
    booking.bookingId,
    booking.customerId,
    'customer',
    booking.bookingStatus,
    booking.bookingStatus,
    'Customer confirmed vehicle handover inspection checklist.',
  );
}

export async function verifyOtpAndStartTrip(
  driver: DriverProfile,
  booking: BookingRecord,
  enteredOtp: string,
  checklist: VehicleHandoverChecklist,
  notes?: string,
): Promise<void> {
  if (booking.bookingStatus !== 'arrived') {
    throw new Error('Driver must mark Arrived at pickup before verifying OTP and starting the trip.');
  }
  if (!checklist.exteriorWalkaroundOk || !checklist.fuelLevelChecked || !checklist.keysAndDocsVerified) {
    throw new Error('Complete all three vehicle handover checklist items before starting the trip.');
  }
  if (
    !booking.pickupOtpHash ||
    !booking.otpSalt ||
    !booking.otpExpiresAtMs ||
    !booking.otpChallengeSignature
  ) {
    throw new Error('Customer Pickup OTP is not ready yet. Ask the customer to tap Generate OTP.');
  }

  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Driver authentication required.');

  const res = await fetch('/api/trips/otp/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      bookingId: booking.bookingId,
      enteredOtp: enteredOtp.trim(),
      pickupOtpHash: booking.pickupOtpHash,
      otpSalt: booking.otpSalt,
      otpExpiresAtMs: booking.otpExpiresAtMs,
      otpChallengeSignature: booking.otpChallengeSignature,
      otpAttempts: booking.otpAttempts ?? 0,
      otpVerified: Boolean(booking.otpVerified),
    }),
  });

  const verifyResult = (await res.json()) as {
    verified: boolean;
    reason?: string;
    lockIncrement?: boolean;
    nextAttempts?: number;
    error?: { message?: string };
  };

  if (!res.ok || !verifyResult.verified) {
    if (verifyResult.lockIncrement && typeof verifyResult.nextAttempts === 'number') {
      try {
        await updateDoc(doc(db, 'bookings', booking.bookingId), {
          otpAttempts: verifyResult.nextAttempts,
          updatedAt: serverTimestamp(),
        });
      } catch {
        // Ignore if max attempts reached concurrently
      }
    }
    throw new Error(verifyResult.reason || verifyResult.error?.message || 'Invalid Pickup OTP.');
  }

  const check = await validateTransitionOnServer({
    from: 'arrived',
    to: 'in_progress',
    actorRole: 'driver',
    otpVerified: true,
    driverAssigned: true,
    driverVerified: driver.verificationStatus === 'verified',
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Transition to in_progress rejected.');
  }

  const startedAtMs = Date.now();
  const cleanNotes = (notes ?? '').trim().slice(0, 300);
  const path = `bookings/${booking.bookingId}`;

  try {
    await updateDoc(doc(db, 'bookings', booking.bookingId), {
      bookingStatus: 'in_progress',
      otpVerified: true,
      otpVerifiedAt: serverTimestamp(),
      handoverConfirmedByDriver: true,
      handoverChecklist: checklist,
      ...(cleanNotes ? { handoverNotes: cleanNotes } : {}),
      handoverConfirmedAt: serverTimestamp(),
      startedAt: serverTimestamp(),
      startedAtMs,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await appendBookingEvent(
    booking.bookingId,
    driver.driverId,
    'driver',
    'arrived',
    'in_progress',
    `${driver.fullName} verified Pickup OTP, confirmed vehicle handover, and started the trip.`,
  );

  await createBookingNotification(
    booking.customerId,
    booking.bookingId,
    `Trip Started · ${booking.bookingReference}`,
    `${driver.fullName} verified your Pickup OTP and vehicle handover. Have a safe journey.`,
  );
}

export async function completeTripWithServerFare(
  driver: DriverProfile,
  booking: BookingRecord,
  activePricingRule?: PricingRule,
): Promise<{
  actualDurationMinutes: number;
  billableHours: number;
  finalFareInr: number;
  driverNetEarningsInr: number;
  platformCommissionInr: number;
}> {
  if (booking.bookingStatus !== 'in_progress') {
    throw new Error('Only an in-progress trip can be completed.');
  }

  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Driver authentication required.');

  const completedAtMs = Date.now();
  const startedAtMs =
    typeof booking.startedAtMs === 'number'
      ? booking.startedAtMs
      : completedAtMs - booking.estimatedDurationHours * 3600_000;
  const pickupHour24 = Number(booking.pickupTime.split(':')[0] || '10');

  const summaryRes = await fetch('/api/trips/complete-summary', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      bookingType: booking.bookingType,
      estimatedDurationHours: booking.estimatedDurationHours,
      startedAtMs,
      completedAtMs,
      pickupHour24: Number.isNaN(pickupHour24) ? 10 : pickupHour24,
      ruleOverride: activePricingRule,
    }),
  });
  if (!summaryRes.ok) {
    throw new Error('Unable to compute server trip completion fare.');
  }
  const summary = (await summaryRes.json()) as {
    actualDurationMinutes: number;
    billableHours: number;
    rideSubtotalInr: number;
    platformFeeInr: number;
    gstInr: number;
    finalFareInr: number;
    driverNetEarningsInr: number;
    platformCommissionInr: number;
  };

  const check = await validateTransitionOnServer({
    from: 'in_progress',
    to: 'completed',
    actorRole: 'driver',
    driverAssigned: true,
    driverVerified: driver.verificationStatus === 'verified',
  });
  if (!check.allowed) {
    throw new Error(check.reason || 'Transition to completed rejected.');
  }

  const bookingRef = doc(db, 'bookings', booking.bookingId);
  const driverRef = doc(db, 'drivers', driver.driverId);

  await runTransaction(db, async (tx) => {
    const [bSnap, dSnap] = await Promise.all([tx.get(bookingRef), tx.get(driverRef)]);
    if (!bSnap.exists()) throw new Error('Booking not found.');
    const bData = bSnap.data() as BookingRecord;
    if (bData.bookingStatus !== 'in_progress' || bData.assignedDriverId !== driver.driverId) {
      throw new Error('Booking is no longer active for completion.');
    }

    tx.update(bookingRef, {
      bookingStatus: 'completed',
      completedAt: serverTimestamp(),
      completedAtMs,
      actualDurationMinutes: summary.actualDurationMinutes,
      finalFare: summary.finalFareInr,
      driverFinalEarnings: summary.driverNetEarningsInr,
      rideSubtotalInr: summary.rideSubtotalInr,
      platformFeeInr: summary.platformFeeInr,
      gstInr: summary.gstInr,
      platformCommissionInr: summary.platformCommissionInr,
      updatedAt: serverTimestamp(),
    });

    if (dSnap.exists()) {
      const dData = dSnap.data() as DriverProfile;
      tx.update(driverRef, {
        availabilityStatus: 'online',
        totalTrips: (dData.totalTrips ?? 0) + 1,
        updatedAt: serverTimestamp(),
      });
    }
  });

  await stopDriverLocationSharing(driver.driverId);

  await appendBookingEvent(
    booking.bookingId,
    driver.driverId,
    'driver',
    'in_progress',
    'completed',
    `Trip completed in ${summary.actualDurationMinutes} min (${summary.billableHours}h billable). Final fare ₹${summary.finalFareInr}.`,
  );

  await Promise.all([
    createBookingNotification(
      booking.customerId,
      booking.bookingId,
      `Trip Completed · ${booking.bookingReference}`,
      `Final fare: ₹${summary.finalFareInr} (${summary.actualDurationMinutes} mins). Thank you for riding with DriveMithra.`,
    ),
    createBookingNotification(
      driver.driverId,
      booking.bookingId,
      `Trip Completed · ${booking.bookingReference}`,
      `Completed ${booking.vehicleSummary}. Estimated net chauffeur payout: ₹${summary.driverNetEarningsInr}.`,
    ),
  ]);

  return summary;
}

export async function generateTripShareLink(
  booking: BookingRecord,
  _sharedByName?: string,
): Promise<{ token: string; shareUrl: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Sign in required to share trip details.');

  const city = booking.city || 'Hyderabad';
  const driverFirstName = (booking.assignedDriverName || 'Chauffeur').trim().split(/\s+/)[0] || 'Chauffeur';
  const pickupArea = booking.pickupArea || redactAddressToZone(booking.pickupAddress, city);
  const destinationArea = booking.destinationAddress
    ? redactAddressToZone(booking.destinationAddress, city)
    : undefined;

  const res = await fetch('/api/trips/share-token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      bookingId: booking.bookingId,
      bookingReference: booking.bookingReference,
      city,
      vehicleSummary: booking.vehicleSummary,
      driverFirstName,
      pickupArea,
      ...(destinationArea ? { destinationArea } : {}),
      bookingStatus: booking.bookingStatus,
      ...(booking.driverEtaMinutes !== undefined ? { etaMinutes: booking.driverEtaMinutes } : {}),
    }),
  });
  const json = (await res.json()) as { token?: string; error?: { message?: string } };
  if (!res.ok || !json.token) {
    throw new Error(json.error?.message || 'Unable to generate family trip share link.');
  }

  return {
    token: json.token,
    shareUrl: `${window.location.origin}/?shareTrip=${encodeURIComponent(json.token)}`,
  };
}

export async function createEmergencyIncident(input: {
  booking?: BookingRecord | null;
  reporterUid: string;
  reporterName: string;
  reporterRole: UserRole;
  incidentType: EmergencyIncidentType;
  severity: EmergencySeverity;
  description: string;
  latitude?: number;
  longitude?: number;
}): Promise<EmergencyIncidentRecord> {
  const incidentId = generateId('sos');
  const path = `emergency_incidents/${incidentId}`;
  const cleanDescription = input.description.trim().slice(0, 500) || 'Emergency SOS alert triggered';

  const payload = {
    incidentId,
    ...(input.booking ? { bookingId: input.booking.bookingId, bookingReference: input.booking.bookingReference } : {}),
    reporterUid: input.reporterUid,
    reporterName: input.reporterName.trim().slice(0, 100) || 'DriveMithra User',
    reporterRole: input.reporterRole,
    ...(input.booking?.customerId ? { customerId: input.booking.customerId } : {}),
    ...(input.booking?.assignedDriverId ? { driverId: input.booking.assignedDriverId } : {}),
    incidentType: input.incidentType,
    severity: input.severity,
    description: cleanDescription,
    ...(typeof input.latitude === 'number' ? { latitude: input.latitude } : {}),
    ...(typeof input.longitude === 'number' ? { longitude: input.longitude } : {}),
    status: 'open' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'emergency_incidents', incidentId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  if (input.booking) {
    await appendBookingEvent(
      input.booking.bookingId,
      input.reporterUid,
      input.reporterRole,
      input.booking.bookingStatus,
      input.booking.bookingStatus,
      `Safety / SOS incident logged (${input.incidentType.toUpperCase()}): ${cleanDescription.slice(0, 180)}`,
    );
  }

  return {
    ...payload,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function listUserEmergencyIncidents(uid: string): Promise<EmergencyIncidentRecord[]> {
  const path = 'emergency_incidents';
  try {
    const q = query(collection(db, path), where('reporterUid', '==', uid), limit(25));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as EmergencyIncidentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListEmergencyIncidents(): Promise<EmergencyIncidentRecord[]> {
  const path = 'emergency_incidents';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as EmergencyIncidentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateEmergencyIncident(
  incidentId: string,
  status: EmergencyStatus,
  adminNotes?: string,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required.');
  const path = `emergency_incidents/${incidentId}`;
  try {
    await updateDoc(doc(db, 'emergency_incidents', incidentId), {
      status,
      ...(adminNotes !== undefined ? { adminNotes: adminNotes.trim().slice(0, 400) } : {}),
      resolvedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      `INCIDENT_${status.toUpperCase()}`,
      'emergency_incidents',
      incidentId,
      `Updated emergency incident ${incidentId} to ${status}${adminNotes ? `: ${adminNotes.slice(0, 120)}` : ''}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createSupportTicket(input: {
  userId: string;
  userName: string;
  userRole: UserRole;
  booking?: BookingRecord | null;
  category: SupportTicketCategory;
  subject: string;
  description: string;
}): Promise<SupportTicketRecord> {
  const ticketId = generateId('tkt');
  const path = `support_tickets/${ticketId}`;
  const cleanSubject = input.subject.trim().slice(0, 120);
  const cleanDesc = input.description.trim().slice(0, 600);
  if (cleanSubject.length < 3) throw new Error('Enter a brief subject (at least 3 characters).');
  if (cleanDesc.length < 5) throw new Error('Describe your issue (at least 5 characters).');

  const payload = {
    ticketId,
    userId: input.userId,
    userName: input.userName.trim().slice(0, 100) || 'DriveMithra User',
    userRole: input.userRole,
    ...(input.booking ? { bookingId: input.booking.bookingId, bookingReference: input.booking.bookingReference } : {}),
    category: input.category,
    subject: cleanSubject,
    description: cleanDesc,
    status: 'open' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'support_tickets', ticketId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return {
    ...payload,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

export async function listUserSupportTickets(uid: string): Promise<SupportTicketRecord[]> {
  const path = 'support_tickets';
  try {
    const q = query(collection(db, path), where('userId', '==', uid), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as SupportTicketRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminListSupportTickets(): Promise<SupportTicketRecord[]> {
  const path = 'support_tickets';
  try {
    const snap = await getDocs(query(collection(db, path), limit(50)));
    return snap.docs.map((d) => d.data() as SupportTicketRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminResolveSupportTicket(
  ticketId: string,
  status: SupportTicketStatus,
  adminResolution?: string,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required.');
  const path = `support_tickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'support_tickets', ticketId), {
      status,
      ...(adminResolution !== undefined ? { adminResolution: adminResolution.trim().slice(0, 400) } : {}),
      resolvedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      `TICKET_${status.toUpperCase()}`,
      'support_tickets',
      ticketId,
      `Marked support ticket ${ticketId} as ${status}${adminResolution ? `: ${adminResolution.slice(0, 120)}` : ''}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function submitPublicContactInquiry(input: {
  fullName: string;
  email: string;
  phone?: string;
  topic: import('../types/domain').ContactInquiryTopic;
  message: string;
}): Promise<{ inquiryId: string; ticketRef: string }> {
  const res = await fetch('/api/support/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fullName: input.fullName,
      email: input.email,
      phone: input.phone ?? '',
      topic: input.topic,
      message: input.message,
    }),
  });

  const body = (await res.json().catch(() => ({}))) as {
    validated?: boolean;
    inquiryId?: string;
    ticketRef?: string;
    sanitized?: {
      fullName: string;
      email: string;
      phone: string;
      topic: import('../types/domain').ContactInquiryTopic;
      message: string;
    };
    error?: { message?: string };
  };

  if (!res.ok || !body.validated || !body.inquiryId || !body.ticketRef || !body.sanitized) {
    throw new Error(body.error?.message || 'Unable to validate your enquiry. Please check all fields.');
  }

  const path = `contact_inquiries/${body.inquiryId}`;
  try {
    await setDoc(doc(db, 'contact_inquiries', body.inquiryId), {
      inquiryId: body.inquiryId,
      ticketRef: body.ticketRef,
      fullName: body.sanitized.fullName,
      email: body.sanitized.email,
      phone: body.sanitized.phone,
      topic: body.sanitized.topic,
      message: body.sanitized.message,
      status: 'open',
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return { inquiryId: body.inquiryId, ticketRef: body.ticketRef };
}

export async function adminListContactInquiries(): Promise<
  import('../types/domain').ContactInquiryRecord[]
> {
  const path = 'contact_inquiries';
  try {
    const snap = await getDocs(
      query(collection(db, path), orderBy('createdAt', 'desc'), limit(50)),
    );
    return snap.docs.map((d) => d.data() as import('../types/domain').ContactInquiryRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminUpdateContactInquiryStatus(
  inquiryId: string,
  status: import('../types/domain').ContactInquiryStatus,
  adminNotes?: string,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Authorized staff sign-in required.');
  const path = `contact_inquiries/${inquiryId}`;
  try {
    await updateDoc(doc(db, 'contact_inquiries', inquiryId), {
      status,
      ...(adminNotes !== undefined ? { adminNotes: adminNotes.trim().slice(0, 400) } : {}),
      resolvedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      `CONTACT_INQUIRY_${status.toUpperCase()}`,
      'contact_inquiries',
      inquiryId,
      `Marked public contact enquiry ${inquiryId} as ${status}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// =========================================================================
// PHASE 6: RAZORPAY CHECKOUT, PAYMENTS, DRIVER EARNINGS, PAYOUTS & REFUNDS
// =========================================================================

export interface RazorpayClientConfigStatus {
  configured: boolean;
  mode: 'test' | 'live' | 'unconfigured';
  webhookConfigured: boolean;
  keyIdPreview?: string;
}

export interface ServerTripAccountingSummary {
  rideSubtotalInr: number;
  platformFeeInr: number;
  gstInr: number;
  grossFareInr: number;
  platformCommissionInr: number;
  driverNetEarningsInr: number;
  platformTotalRevenueInr: number;
}

export type CreateOrderClientResult =
  | {
      configured: true;
      mode: 'test' | 'live';
      keyId: string;
      orderId: string;
      amountInr: number;
      amountPaise: number;
      currency: 'INR';
      receipt: string;
      accounting: ServerTripAccountingSummary;
      orderAttestation: string;
    }
  | {
      configured: false;
      code: 'RAZORPAY_NOT_CONFIGURED';
      message: string;
      accounting: ServerTripAccountingSummary;
    };

let razorpayScriptPromise: Promise<boolean> | null = null;

export function loadRazorpayCheckoutScript(): Promise<boolean> {
  if (typeof window === 'undefined') return Promise.resolve(false);
  if ((window as unknown as { Razorpay?: unknown }).Razorpay) {
    return Promise.resolve(true);
  }
  if (razorpayScriptPromise) return razorpayScriptPromise;

  razorpayScriptPromise = new Promise<boolean>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]',
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(true));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => {
      razorpayScriptPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });
  return razorpayScriptPromise;
}

export async function fetchRazorpayStatus(): Promise<RazorpayClientConfigStatus> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    return { configured: false, mode: 'unconfigured', webhookConfigured: false };
  }
  try {
    const res = await fetch('/api/payments/razorpay/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) {
      return { configured: false, mode: 'unconfigured', webhookConfigured: false };
    }
    return (await res.json()) as RazorpayClientConfigStatus;
  } catch {
    return { configured: false, mode: 'unconfigured', webhookConfigured: false };
  }
}

export async function createRazorpayOrderForBooking(
  booking: BookingRecord,
  activeRule?: PricingRule,
): Promise<CreateOrderClientResult> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Authentication required to initiate payment.');
  }

  const billableHours =
    typeof booking.actualDurationMinutes === 'number' && booking.actualDurationMinutes > 0
      ? Math.max(
          Math.round(booking.estimatedDurationHours),
          Math.ceil(booking.actualDurationMinutes / 60),
        )
      : booking.estimatedDurationHours;
  const pickupHour24 = Number(booking.pickupTime.split(':')[0] || '10');
  const payableAmountInr = booking.finalFare ?? booking.estimatedFare;

  const res = await fetch('/api/payments/razorpay/create-order', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      bookingId: booking.bookingId,
      bookingReference: booking.bookingReference,
      driverId: booking.assignedDriverId ?? '',
      bookingType: booking.bookingType,
      billableHours: Math.max(1, Math.min(24, billableHours)),
      pickupHour24: Number.isNaN(pickupHour24) ? 10 : pickupHour24,
      ruleOverride: activeRule,
    }),
  });

  const json = (await res.json()) as CreateOrderClientResult & {
    error?: { message?: string };
  };

  if (res.status === 503 && json && 'configured' in json && json.configured === false) {
    return json;
  }
  if (!res.ok || !('configured' in json) || !json.configured) {
    throw new Error(json.error?.message || 'Unable to create Razorpay payment order.');
  }

  const paymentId = `pay_${booking.bookingId}`;
  const payRef = doc(db, 'payments', paymentId);
  const bookingRef = doc(db, 'bookings', booking.bookingId);
  const existingPay = await getDoc(payRef);
  const now = serverTimestamp();

  try {
    const batch = writeBatch(db);
    if (!existingPay.exists()) {
      batch.set(payRef, {
        paymentId,
        bookingId: booking.bookingId,
        bookingReference: booking.bookingReference,
        customerId: booking.customerId,
        ...(booking.assignedDriverId ? { driverId: booking.assignedDriverId } : {}),
        amount: payableAmountInr,
        rideSubtotalInr: json.accounting.rideSubtotalInr,
        platformFeeInr: json.accounting.platformFeeInr,
        gstInr: json.accounting.gstInr,
        platformCommissionInr: json.accounting.platformCommissionInr,
        driverNetEarningsInr: json.accounting.driverNetEarningsInr,
        currency: 'INR',
        paymentGateway: 'razorpay',
        gatewayOrderId: json.orderId,
        paymentStatus: 'created',
        refundStatus: 'none',
        createdAt: now,
        updatedAt: now,
      });
    } else {
      batch.update(payRef, {
        ...(booking.assignedDriverId ? { driverId: booking.assignedDriverId } : {}),
        rideSubtotalInr: json.accounting.rideSubtotalInr,
        platformFeeInr: json.accounting.platformFeeInr,
        gstInr: json.accounting.gstInr,
        platformCommissionInr: json.accounting.platformCommissionInr,
        driverNetEarningsInr: json.accounting.driverNetEarningsInr,
        gatewayOrderId: json.orderId,
        paymentStatus: 'created',
        updatedAt: now,
      });
    }

    batch.update(bookingRef, {
      bookingStatus: 'payment_pending',
      paymentStatus: 'order_created',
      razorpayOrderId: json.orderId,
      updatedAt: now,
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `payments/${paymentId}`);
  }

  return json;
}

export async function verifyAndRecordBookingPayment(
  booking: BookingRecord,
  razorpayPayload: {
    razorpay_order_id: string;
    razorpay_payment_id: string;
    razorpay_signature: string;
  },
  orderAttestation: string,
): Promise<{
  receiptNumber: string;
  paymentMethod: PaymentMethodType;
  driverNetEarningsInr: number;
}> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) throw new Error('Authentication required to verify payment.');

  const res = await fetch('/api/payments/razorpay/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      bookingId: booking.bookingId,
      razorpayOrderId: razorpayPayload.razorpay_order_id,
      razorpayPaymentId: razorpayPayload.razorpay_payment_id,
      razorpaySignature: razorpayPayload.razorpay_signature,
      orderAttestation,
    }),
  });

  const verifyJson = (await res.json()) as {
    verified: boolean;
    reason?: string;
    receiptNumber?: string;
    paymentMethod?: PaymentMethodType;
    serverProof?: string;
    attestation?: {
      amountInr: number;
      rideSubtotalInr: number;
      platformFeeInr: number;
      gstInr: number;
      platformCommissionInr: number;
      driverNetEarningsInr: number;
    };
  };

  if (!res.ok || !verifyJson.verified || !verifyJson.serverProof || !verifyJson.attestation) {
    throw new Error(verifyJson.reason || 'Razorpay payment verification failed.');
  }

  const paymentId = `pay_${booking.bookingId}`;
  const earningId = `earn_${booking.bookingId}`;
  const payRef = doc(db, 'payments', paymentId);
  const earnRef = doc(db, 'driver_earnings', earningId);
  const bookingRef = doc(db, 'bookings', booking.bookingId);

  const [existingPay, existingEarn] = await Promise.all([
    getDoc(payRef),
    booking.assignedDriverId ? getDoc(earnRef) : Promise.resolve(null),
  ]);

  const now = serverTimestamp();
  const paidAtMs = Date.now();
  const receiptNumber =
    verifyJson.receiptNumber || `SRT-RCPT-${booking.bookingReference.replace(/[^A-Z0-9]/gi, '')}`;
  const paymentMethod: PaymentMethodType = verifyJson.paymentMethod || 'upi';
  const expectedAmount = booking.finalFare ?? booking.estimatedFare;
  if (existingPay.exists()) {
    const existingAmount = (existingPay.data() as PaymentRecord).amount;
    if (existingAmount !== expectedAmount) {
      throw new Error(
        `Payment order amount (₹${existingAmount}) no longer matches the booking fare (₹${expectedAmount}). Contact Operations to reconcile before retrying.`,
      );
    }
  }
  const att = verifyJson.attestation;

  const batch = writeBatch(db);
  if (!existingPay.exists()) {
    batch.set(payRef, {
      paymentId,
      bookingId: booking.bookingId,
      bookingReference: booking.bookingReference,
      customerId: booking.customerId,
      ...(booking.assignedDriverId ? { driverId: booking.assignedDriverId } : {}),
      amount: expectedAmount,
      rideSubtotalInr: att.rideSubtotalInr,
      platformFeeInr: att.platformFeeInr,
      gstInr: att.gstInr,
      platformCommissionInr: att.platformCommissionInr,
      driverNetEarningsInr: att.driverNetEarningsInr,
      currency: 'INR',
      paymentGateway: 'razorpay',
      gatewayOrderId: razorpayPayload.razorpay_order_id,
      gatewayPaymentId: razorpayPayload.razorpay_payment_id,
      gatewaySignature: razorpayPayload.razorpay_signature,
      serverProof: verifyJson.serverProof,
      receiptNumber,
      paymentMethod,
      paymentStatus: 'captured',
      refundStatus: 'none',
      paidAtMs,
      createdAt: now,
      updatedAt: now,
    });
  } else {
    batch.update(payRef, {
      ...(booking.assignedDriverId ? { driverId: booking.assignedDriverId } : {}),
      rideSubtotalInr: att.rideSubtotalInr,
      platformFeeInr: att.platformFeeInr,
      gstInr: att.gstInr,
      platformCommissionInr: att.platformCommissionInr,
      driverNetEarningsInr: att.driverNetEarningsInr,
      gatewayOrderId: razorpayPayload.razorpay_order_id,
      gatewayPaymentId: razorpayPayload.razorpay_payment_id,
      gatewaySignature: razorpayPayload.razorpay_signature,
      serverProof: verifyJson.serverProof,
      receiptNumber,
      paymentMethod,
      paymentStatus: 'captured',
      refundStatus: 'none',
      paidAtMs,
      updatedAt: now,
    });
  }

  if (booking.assignedDriverId && (!existingEarn || !existingEarn.exists())) {
    batch.set(earnRef, {
      earningId,
      driverId: booking.assignedDriverId,
      bookingId: booking.bookingId,
      bookingReference: booking.bookingReference,
      grossFare: expectedAmount,
      rideSubtotalInr: att.rideSubtotalInr,
      platformCommission: att.platformCommissionInr,
      deductions: 0,
      netEarnings: att.driverNetEarningsInr,
      earningStatus: 'available',
      earnedAtMs: paidAtMs,
      createdAt: now,
      updatedAt: now,
    });
  }

  batch.update(bookingRef, {
    bookingStatus: 'payment_completed',
    paymentStatus: 'paid',
    razorpayOrderId: razorpayPayload.razorpay_order_id,
    razorpayPaymentId: razorpayPayload.razorpay_payment_id,
    receiptNumber,
    rideSubtotalInr: att.rideSubtotalInr,
    platformFeeInr: att.platformFeeInr,
    gstInr: att.gstInr,
    platformCommissionInr: att.platformCommissionInr,
    paidAt: now,
    updatedAt: now,
  });

  const batchPath = [
    `payments/${paymentId}`,
    ...(booking.assignedDriverId && (!existingEarn || !existingEarn.exists())
      ? [`driver_earnings/${earningId}`]
      : []),
    `bookings/${booking.bookingId}`,
  ].join(', ');

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, batchPath);
  }

  await appendBookingEvent(
    booking.bookingId,
    booking.customerId,
    'customer',
    booking.bookingStatus,
    'payment_completed',
    `Razorpay payment captured (${paymentMethod.toUpperCase()}). Receipt ${receiptNumber} · ₹${expectedAmount}.`,
  );

  await Promise.all([
    createBookingNotification(
      booking.customerId,
      booking.bookingId,
      `Payment Receipt · ${booking.bookingReference}`,
      `₹${expectedAmount} paid via Razorpay (${paymentMethod.toUpperCase()}). Receipt #${receiptNumber}.`,
    ),
    ...(booking.assignedDriverId
      ? [
          createBookingNotification(
            booking.assignedDriverId,
            booking.bookingId,
            `Earnings Credited · ${booking.bookingReference}`,
            `Net earnings of ₹${att.driverNetEarningsInr} are now available for payout.`,
          ),
        ]
      : []),
  ]);

  return {
    receiptNumber,
    paymentMethod,
    driverNetEarningsInr: att.driverNetEarningsInr,
  };
}

export async function markBookingPaymentFailed(
  booking: BookingRecord,
  orderId?: string,
  reason?: string,
): Promise<void> {
  const paymentId = `pay_${booking.bookingId}`;
  const payRef = doc(db, 'payments', paymentId);
  const bookingRef = doc(db, 'bookings', booking.bookingId);
  const now = serverTimestamp();

  try {
    const existingPay = await getDoc(payRef);
    const batch = writeBatch(db);
    if (existingPay.exists()) {
      const currentStatus = (existingPay.data() as PaymentRecord).paymentStatus;
      if (currentStatus === 'created' || currentStatus === 'failed') {
        batch.update(payRef, {
          paymentStatus: 'failed',
          ...(orderId ? { gatewayOrderId: orderId } : {}),
          updatedAt: now,
        });
      }
    }
    if (booking.bookingStatus === 'completed' || booking.bookingStatus === 'payment_pending') {
      batch.update(bookingRef, {
        bookingStatus: 'payment_failed',
        paymentStatus: 'failed',
        ...(orderId ? { razorpayOrderId: orderId } : {}),
        updatedAt: now,
      });
    }
    await batch.commit();

    await appendBookingEvent(
      booking.bookingId,
      booking.customerId,
      'customer',
      booking.bookingStatus,
      'payment_failed',
      reason ? `Payment attempt failed: ${reason.slice(0, 180)}` : 'Payment attempt was not completed.',
    );
  } catch {
    // Failure status recording should not mask checkout error message
  }
}

export async function listCustomerPayments(customerId: string): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const q = query(collection(db, path), where('customerId', '==', customerId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PaymentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listCustomerRefunds(customerId: string): Promise<RefundRecord[]> {
  const path = 'refunds';
  try {
    const q = query(collection(db, path), where('customerId', '==', customerId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as RefundRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function requestBookingRefund(
  booking: BookingRecord,
  payment: PaymentRecord | undefined,
  reason: string,
): Promise<RefundRecord> {
  if (booking.bookingStatus !== 'payment_completed') {
    throw new Error('Refunds can only be requested on completed and paid trips.');
  }
  const cleanReason = reason.trim().slice(0, 300);
  if (cleanReason.length < 5) {
    throw new Error('Please explain the reason for this refund request (at least 5 characters).');
  }

  const refundId = `refund_${booking.bookingId}`;
  const paymentId = payment?.paymentId ?? `pay_${booking.bookingId}`;
  const amount = payment?.amount ?? booking.finalFare ?? booking.estimatedFare;
  const now = serverTimestamp();

  const payload = {
    refundId,
    bookingId: booking.bookingId,
    bookingReference: booking.bookingReference,
    paymentId,
    customerId: booking.customerId,
    amount,
    reason: cleanReason,
    status: 'requested' as const,
    createdAt: now,
    updatedAt: now,
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'refunds', refundId), payload);
    batch.update(doc(db, 'bookings', booking.bookingId), {
      bookingStatus: 'refund_pending',
      paymentStatus: 'refund_pending',
      refundReason: cleanReason,
      refundRequestedAt: now,
      updatedAt: now,
    });
    await batch.commit();

    await appendBookingEvent(
      booking.bookingId,
      booking.customerId,
      'customer',
      'payment_completed',
      'refund_pending',
      `Customer requested refund of ₹${amount}: ${cleanReason}`,
    );

    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `refunds/${refundId}`);
  }
}

export async function listDriverPayments(driverId: string): Promise<PaymentRecord[]> {
  const path = 'payments';
  try {
    const q = query(collection(db, path), where('driverId', '==', driverId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PaymentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listDriverEarnings(driverId: string): Promise<DriverEarningRecord[]> {
  const path = 'driver_earnings';
  try {
    const q = query(collection(db, path), where('driverId', '==', driverId), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DriverEarningRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listDriverPayouts(driverId: string): Promise<PayoutRecord[]> {
  const path = 'payouts';
  try {
    const q = query(collection(db, path), where('driverId', '==', driverId), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PayoutRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function requestDriverPayout(
  driver: DriverProfile,
  availableEarnings: DriverEarningRecord[],
  pendingPayouts: PayoutRecord[],
  payoutMethod: PayoutMethod,
  accountHint: string,
): Promise<PayoutRecord> {
  const cleanHint = accountHint.trim().slice(0, 120);
  if (cleanHint.length < 3) {
    throw new Error('Enter your UPI ID or masked bank account details (min 3 characters).');
  }

  const lockedEarningIds = new Set(
    pendingPayouts
      .filter((p) => p.payoutStatus === 'requested' || p.payoutStatus === 'approved')
      .flatMap((p) => p.earningIds ?? []),
  );

  const eligible = availableEarnings.filter(
    (e) => e.earningStatus === 'available' && !lockedEarningIds.has(e.earningId),
  );
  const amount = eligible.reduce((sum, e) => sum + (e.netEarnings || 0), 0);

  if (eligible.length === 0 || amount < 100) {
    throw new Error('Minimum ₹100 in unlocked available earnings is required to request a payout.');
  }

  const payoutId = generateId('payo');
  const now = serverTimestamp();
  const payload = {
    payoutId,
    driverId: driver.driverId,
    driverName: driver.fullName,
    amount: Math.round(amount),
    payoutMethod,
    accountHint: cleanHint,
    payoutStatus: 'requested' as const,
    earningIds: eligible.slice(0, 100).map((e) => e.earningId),
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'payouts', payoutId), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `payouts/${payoutId}`);
  }
}

export async function adminListPayments(): Promise<PaymentRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payments'), limit(60)));
    return snap.docs.map((d) => d.data() as PaymentRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payments');
  }
}

export async function adminListDriverEarnings(): Promise<DriverEarningRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'driver_earnings'), limit(80)));
    return snap.docs.map((d) => d.data() as DriverEarningRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'driver_earnings');
  }
}

export async function adminListPayouts(): Promise<PayoutRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'payouts'), limit(60)));
    return snap.docs.map((d) => d.data() as PayoutRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'payouts');
  }
}

export async function adminListRefunds(): Promise<RefundRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'refunds'), limit(60)));
    return snap.docs.map((d) => d.data() as RefundRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'refunds');
  }
}

export async function adminProcessPayout(
  payout: PayoutRecord,
  nextStatus: 'approved' | 'processed' | 'rejected',
  refOrReason?: string,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required.');
  const cleanInput = (refOrReason ?? '').trim().slice(0, nextStatus === 'rejected' ? 300 : 120);
  if (nextStatus === 'processed' && cleanInput.length < 4) {
    throw new Error('Enter a bank UTR or UPI settlement reference before marking Paid Out.');
  }

  const now = serverTimestamp();
  const batch = writeBatch(db);
  batch.update(doc(db, 'payouts', payout.payoutId), {
    payoutStatus: nextStatus,
    reviewedBy: actor.uid,
    updatedAt: now,
    ...(nextStatus === 'processed'
      ? { transactionReference: cleanInput, processedAt: now }
      : nextStatus === 'rejected' && cleanInput
        ? { rejectionReason: cleanInput }
        : {}),
  });

  if (nextStatus === 'processed') {
    for (const earningId of payout.earningIds ?? []) {
      batch.update(doc(db, 'driver_earnings', earningId), {
        earningStatus: 'paid_out',
        payoutId: payout.payoutId,
        updatedAt: now,
      });
    }
  }

  try {
    await batch.commit();
    await writeAdminAuditLog(
      `PAYOUT_${nextStatus.toUpperCase()}`,
      'payouts',
      payout.payoutId,
      `Marked ₹${payout.amount} payout for ${payout.driverName} as ${nextStatus}${cleanInput ? ` (${cleanInput})` : ''}.`,
    );
    await adminSendNotification(
      payout.driverId,
      nextStatus === 'processed'
        ? `Payout Settled · ₹${payout.amount}`
        : nextStatus === 'approved'
          ? `Payout Approved · ₹${payout.amount}`
          : `Payout Request Rejected`,
      nextStatus === 'processed'
        ? `₹${payout.amount} transferred via ${payout.payoutMethod.toUpperCase()}. Ref: ${cleanInput}.`
        : nextStatus === 'approved'
          ? `Your ₹${payout.amount} payout request has been approved and queued for settlement.`
          : `Your ₹${payout.amount} payout request was rejected${cleanInput ? `: ${cleanInput}` : '.'}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `payouts/${payout.payoutId}`);
  }
}

export async function adminProcessRefund(
  refund: RefundRecord,
  action: 'processed' | 'rejected',
  adminNotes?: string,
  executeGatewayRefund = true,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required.');
  const token = await actor.getIdToken();

  let gatewayRefundId: string | undefined;
  const paymentSnap = await getDoc(doc(db, 'payments', refund.paymentId));
  const paymentData = paymentSnap.exists() ? (paymentSnap.data() as PaymentRecord) : undefined;

  if (action === 'processed' && executeGatewayRefund && paymentData?.gatewayPaymentId) {
    const res = await fetch('/api/payments/razorpay/refund', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        gatewayPaymentId: paymentData.gatewayPaymentId,
        amountInr: refund.amount,
        reason: refund.reason,
      }),
    });
    const json = (await res.json()) as {
      configured?: boolean;
      gatewayRefundId?: string;
      message?: string;
      error?: { message?: string };
    };
    if (!res.ok) {
      throw new Error(
        json.message || json.error?.message || 'Razorpay gateway refund failed.',
      );
    }
    gatewayRefundId = json.gatewayRefundId;
  }

  const cleanNotes = (adminNotes ?? '').trim().slice(0, 300);
  const now = serverTimestamp();
  const batch = writeBatch(db);

  batch.update(doc(db, 'refunds', refund.refundId), {
    status: action,
    reviewedBy: actor.uid,
    updatedAt: now,
    ...(gatewayRefundId ? { gatewayRefundId } : {}),
    ...(cleanNotes ? { adminNotes: cleanNotes } : {}),
  });

  if (paymentSnap.exists()) {
    batch.update(doc(db, 'payments', refund.paymentId), {
      paymentStatus: action === 'processed' ? 'refunded' : 'captured',
      refundStatus: action === 'processed' ? 'processed' : 'rejected',
      updatedAt: now,
    });
  }

  batch.update(doc(db, 'bookings', refund.bookingId), {
    bookingStatus: action === 'processed' ? 'refunded' : 'payment_completed',
    paymentStatus: action === 'processed' ? 'refunded' : 'paid',
    updatedAt: now,
  });

  try {
    await batch.commit();
    await appendBookingEvent(
      refund.bookingId,
      actor.uid,
      'admin',
      'refund_pending',
      action === 'processed' ? 'refunded' : 'payment_completed',
      action === 'processed'
        ? `Refund of ₹${refund.amount} processed${gatewayRefundId ? ` (Razorpay ${gatewayRefundId})` : ''}.`
        : `Refund request declined${cleanNotes ? `: ${cleanNotes}` : ''}.`,
    );
    await writeAdminAuditLog(
      `REFUND_${action.toUpperCase()}`,
      'refunds',
      refund.refundId,
      `${action === 'processed' ? 'Refunded' : 'Declined'} ₹${refund.amount} for ${refund.bookingReference}.`,
    );
    await createBookingNotification(
      refund.customerId,
      refund.bookingId,
      action === 'processed'
        ? `Refund Processed · ₹${refund.amount}`
        : `Refund Request Update · ${refund.bookingReference}`,
      action === 'processed'
        ? `₹${refund.amount} refund for ${refund.bookingReference} has been initiated${gatewayRefundId ? ` (Ref ${gatewayRefundId})` : ''}.`
        : `Your refund request for ${refund.bookingReference} was declined${cleanNotes ? `: ${cleanNotes}` : '.'}`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `refunds/${refund.refundId}`);
  }
}

function escapeHtml(text: unknown): string {
  return String(text ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function downloadBookingReceiptHtml(booking: BookingRecord, payment?: PaymentRecord): void {
  const totalInr = payment?.amount ?? booking.finalFare ?? booking.estimatedFare;
  const rideSubtotalInr = payment?.rideSubtotalInr ?? booking.rideSubtotalInr ?? Math.round(totalInr * 0.88);
  const platformFeeInr = payment?.platformFeeInr ?? booking.platformFeeInr ?? Math.round(totalInr * 0.07);
  const gstInr = payment?.gstInr ?? booking.gstInr ?? Math.max(0, totalInr - rideSubtotalInr - platformFeeInr);
  const receiptNo = payment?.receiptNumber || booking.receiptNumber || `SRT-RCPT-${booking.bookingReference}`;

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>DriveMithra Receipt ${escapeHtml(receiptNo)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #111827; max-width: 680px; margin: 40px auto; padding: 24px; line-height: 1.5; }
    .card { border: 1px solid #E5E7EB; border-radius: 16px; padding: 28px; }
    .header { display: flex; justify-content: space-between; border-bottom: 1px solid #E5E7EB; padding-bottom: 16px; margin-bottom: 20px; }
    .brand { font-size: 20px; font-weight: 700; color: #0B192C; }
    .muted { color: #64748B; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    td, th { text-align: left; padding: 10px 4px; border-bottom: 1px solid #F1F5F9; font-size: 14px; }
    td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
    .total { font-weight: 700; font-size: 16px; color: #0B192C; border-top: 2px solid #0B192C; }
  </style>
</head>
<body>
  <div class="card">
    <div class="header">
      <div>
        <div class="brand">DriveMithra — Personal Driver Booking Platform</div>
        <div class="muted">Your Car. Your Driver. Your Mithra. · Hyderabad, Telangana · Official Tax Invoice & Payment Receipt</div>
      </div>
      <div style="text-align:right">
        <div><strong>${escapeHtml(receiptNo)}</strong></div>
        <div class="muted">Booking ${escapeHtml(booking.bookingReference)}</div>
      </div>
    </div>
    <p><strong>Vehicle:</strong> ${escapeHtml(booking.vehicleSummary)}<br/>
       <strong>Pickup:</strong> ${escapeHtml(booking.pickupAddress)} (${escapeHtml(booking.bookingDate)} ${escapeHtml(booking.pickupTime)})<br/>
       ${booking.assignedDriverName ? `<strong>Assigned Chauffeur:</strong> ${escapeHtml(booking.assignedDriverName)}<br/>` : ''}
       <strong>Payment Method:</strong> ${escapeHtml((payment?.paymentMethod || 'Razorpay').toUpperCase())} · ${escapeHtml(payment?.gatewayPaymentId || booking.razorpayPaymentId || 'Verified')}
    </p>
    <table>
      <thead><tr><th>Description</th><th class="num">Amount (INR)</th></tr></thead>
      <tbody>
        <tr><td>Chauffeur Service Subtotal (${escapeHtml(booking.bookingType.replace('_', ' '))})</td><td class="num">₹${rideSubtotalInr}</td></tr>
        <tr><td>Platform Dispatch & Safety Fee</td><td class="num">₹${platformFeeInr}</td></tr>
        <tr><td>GST (Tax)</td><td class="num">₹${gstInr}</td></tr>
        <tr class="total"><td>Total Paid (INR)</td><td class="num">₹${totalInr}</td></tr>
      </tbody>
    </table>
    <p class="muted" style="margin-top:20px;">Status: ${escapeHtml(payment?.paymentStatus || booking.paymentStatus)} · Issued by DriveMithra Hyderabad Operations.</p>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeFileRef = booking.bookingReference.replace(/[^A-Za-z0-9_-]/g, '_');
  link.href = url;
  link.download = `DriveMithra-Receipt-${safeFileRef}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function sanitizeCsvCell(v: unknown): string {
  if (typeof v === 'number' && Number.isFinite(v)) {
    return `"${v}"`;
  }
  const raw = String(v ?? '');
  const formulaSafe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${formulaSafe.replaceAll('"', '""')}"`;
}

export function downloadPayoutsCsv(payouts: PayoutRecord[]): void {
  const esc = sanitizeCsvCell;
  const headers = [
    'Payout ID',
    'Driver ID',
    'Driver Name',
    'Amount (INR)',
    'Method',
    'Account / UPI Hint',
    'Status',
    'UTR / Transaction Ref',
    'Earnings Count',
  ];
  const rows = payouts.map((p) =>
    [
      p.payoutId,
      p.driverId,
      p.driverName,
      p.amount,
      p.payoutMethod,
      p.accountHint,
      p.payoutStatus,
      p.transactionReference || '',
      (p.earningIds ?? []).length,
    ]
      .map(esc)
      .join(','),
  );
  const csv = [headers.map(esc).join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `DriveMithra-Payouts-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// =========================================================================
// PHASE 7: CUSTOMER RETENTION (FAVOURITES, DRIVER CIRCLE, REVIEWS) & ADMIN OPS
// =========================================================================

export async function listVerifiedDriversForDirectory(): Promise<DriverProfile[]> {
  try {
    const q = query(
      collection(db, 'drivers'),
      where('verificationStatus', '==', 'verified'),
      limit(50),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DriverProfile);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'drivers');
  }
}

export async function listCustomerFavoriteDrivers(
  customerId: string,
): Promise<FavoriteDriverRecord[]> {
  const path = 'favorite_drivers';
  try {
    const q = query(collection(db, path), where('customerId', '==', customerId), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as FavoriteDriverRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addFavoriteDriver(
  customerId: string,
  driver: {
    driverId: string;
    fullName: string;
    experienceYears: number;
    averageRating: number;
    totalTrips: number;
    serviceAreas: string[];
    transmissionCapabilities: TransmissionType[];
  },
  note?: string,
): Promise<FavoriteDriverRecord> {
  const favoriteId = `${customerId}_${driver.driverId}`;
  const path = `favorite_drivers/${favoriteId}`;
  const now = serverTimestamp();
  const cleanNote = (note ?? '').trim().slice(0, 200);
  const existing = await getDoc(doc(db, 'favorite_drivers', favoriteId));

  const payload = {
    favoriteId,
    customerId,
    driverId: driver.driverId,
    driverName: driver.fullName.slice(0, 100),
    experienceYears: driver.experienceYears,
    averageRating: driver.averageRating || 4.8,
    totalTrips: driver.totalTrips || 0,
    serviceAreas: driver.serviceAreas.length > 0 ? driver.serviceAreas.slice(0, 15) : ['Hyderabad'],
    transmissionCapabilities:
      driver.transmissionCapabilities.length > 0
        ? driver.transmissionCapabilities.slice(0, 2)
        : (['manual'] as TransmissionType[]),
    ...(cleanNote ? { note: cleanNote } : {}),
    createdAt: existing.exists() ? existing.data().createdAt : now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'favorite_drivers', favoriteId), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeFavoriteDriver(customerId: string, driverId: string): Promise<void> {
  const favoriteId = `${customerId}_${driverId}`;
  const path = `favorite_drivers/${favoriteId}`;
  try {
    await deleteDoc(doc(db, 'favorite_drivers', favoriteId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listCustomerDriverCircle(
  customerId: string,
): Promise<DriverCircleMemberRecord[]> {
  const path = 'driver_circles';
  try {
    const q = query(collection(db, path), where('customerId', '==', customerId), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as DriverCircleMemberRecord)
      .sort((a, b) => a.priorityOrder - b.priorityOrder);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveDriverToCircle(
  customerId: string,
  driver: {
    driverId: string;
    fullName: string;
    experienceYears: number;
    averageRating: number;
    serviceAreas: string[];
    transmissionCapabilities: TransmissionType[];
  },
  circleLabel: DriverCircleLabel,
  priorityOrder = 1,
  notes?: string,
): Promise<DriverCircleMemberRecord> {
  const memberId = `${customerId}_${driver.driverId}`;
  const path = `driver_circles/${memberId}`;
  const now = serverTimestamp();
  const cleanNotes = (notes ?? '').trim().slice(0, 240);
  const existing = await getDoc(doc(db, 'driver_circles', memberId));

  const payload = {
    memberId,
    customerId,
    driverId: driver.driverId,
    driverName: driver.fullName.slice(0, 100),
    circleLabel,
    priorityOrder: Math.max(1, Math.min(100, Math.round(priorityOrder))),
    experienceYears: driver.experienceYears,
    averageRating: driver.averageRating || 4.8,
    serviceAreas: driver.serviceAreas.length > 0 ? driver.serviceAreas.slice(0, 15) : ['Hyderabad'],
    transmissionCapabilities:
      driver.transmissionCapabilities.length > 0
        ? driver.transmissionCapabilities.slice(0, 2)
        : (['manual'] as TransmissionType[]),
    ...(cleanNotes ? { notes: cleanNotes } : {}),
    createdAt: existing.exists() ? existing.data().createdAt : now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'driver_circles', memberId), payload);
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function removeDriverFromCircle(customerId: string, driverId: string): Promise<void> {
  const memberId = `${customerId}_${driverId}`;
  const path = `driver_circles/${memberId}`;
  try {
    await deleteDoc(doc(db, 'driver_circles', memberId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listPublishedReviews(driverId?: string): Promise<ReviewRecord[]> {
  const path = 'reviews';
  try {
    const q = driverId
      ? query(
          collection(db, path),
          where('driverId', '==', driverId),
          where('status', '==', 'published'),
          limit(50),
        )
      : query(collection(db, path), where('status', '==', 'published'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReviewRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listCustomerReviews(customerId: string): Promise<ReviewRecord[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, path), where('customerId', '==', customerId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReviewRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function listDriverOwnReviews(driverId: string): Promise<ReviewRecord[]> {
  const path = 'reviews';
  try {
    const q = query(collection(db, path), where('driverId', '==', driverId), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as ReviewRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitBookingReview(
  booking: BookingRecord,
  customerName: string,
  rawInput: unknown,
): Promise<ReviewRecord> {
  if (!booking.assignedDriverId) {
    throw new Error('Cannot review a booking without an assigned driver.');
  }
  const parsed = reviewSubmissionSchema.parse(rawInput);
  const reviewId = `rev_${booking.bookingId}`;
  const path = `reviews/${reviewId}`;

  const existing = await getDoc(doc(db, 'reviews', reviewId));
  if (existing.exists()) {
    throw new Error('You have already submitted a rating and review for this booking.');
  }

  const now = serverTimestamp();
  const payload = {
    reviewId,
    bookingId: booking.bookingId,
    bookingReference: booking.bookingReference,
    customerId: booking.customerId,
    customerName: customerName.trim().slice(0, 100) || 'DriveMithra Customer',
    driverId: booking.assignedDriverId,
    driverName: (booking.assignedDriverName || 'DriveMithra Chauffeur').slice(0, 100),
    rating: parsed.rating,
    comment: parsed.comment,
    tags: parsed.tags,
    status: 'published' as const,
    reported: false,
    createdAt: now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'reviews', reviewId), payload);
    await createBookingNotification(
      booking.assignedDriverId,
      booking.bookingId,
      `New ${parsed.rating}★ Customer Review · ${booking.bookingReference}`,
      `${customerName}: "${parsed.comment.slice(0, 140)}"`,
    );
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function reportDriverReview(
  reviewId: string,
  reporterUid: string,
  reason: string,
): Promise<void> {
  const cleanReason = reason.trim().slice(0, 300);
  if (cleanReason.length < 3) {
    throw new Error('Enter a reason (at least 3 characters) to report this review.');
  }
  const path = `reviews/${reviewId}`;
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      reported: true,
      reportReason: cleanReason,
      reportedBy: reporterUid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminListReviews(): Promise<ReviewRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reviews'), limit(80)));
    return snap.docs.map((d) => d.data() as ReviewRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviews');
  }
}

export async function adminModerateReview(
  reviewId: string,
  status: ReviewStatus,
  dismissReport: boolean,
  adminNotes?: string,
): Promise<void> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required.');
  const path = `reviews/${reviewId}`;
  const cleanNotes = (adminNotes ?? '').trim().slice(0, 300);
  try {
    await updateDoc(doc(db, 'reviews', reviewId), {
      status,
      ...(dismissReport ? { reported: false } : {}),
      ...(cleanNotes ? { adminNotes: cleanNotes } : {}),
      moderatedBy: actor.uid,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      `REVIEW_${status.toUpperCase()}`,
      'reviews',
      reviewId,
      `Set review ${reviewId} status=${status}${dismissReport ? ', cleared report flag' : ''}${cleanNotes ? ` (${cleanNotes})` : ''}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listPromotionalCampaigns(activeOnly = false): Promise<PromotionalCampaign[]> {
  const path = 'promotional_campaigns';
  try {
    const q = activeOnly
      ? query(collection(db, path), where('active', '==', true), limit(25))
      : query(collection(db, path), limit(40));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PromotionalCampaign);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function adminSavePromotionalCampaign(
  rawInput: unknown,
  existingCampaignId?: string,
): Promise<PromotionalCampaign> {
  const parsed = promotionalCampaignSchema.parse(rawInput);
  const campaignId = existingCampaignId || generateId('promo');
  const path = `promotional_campaigns/${campaignId}`;
  const now = serverTimestamp();
  const existing = existingCampaignId
    ? await getDoc(doc(db, 'promotional_campaigns', campaignId))
    : null;

  const payload = {
    campaignId,
    ...parsed,
    createdAt: existing && existing.exists() ? existing.data().createdAt : now,
    updatedAt: now,
  };

  try {
    await setDoc(doc(db, 'promotional_campaigns', campaignId), payload);
    await writeAdminAuditLog(
      existingCampaignId ? 'UPDATE_PROMO_CAMPAIGN' : 'CREATE_PROMO_CAMPAIGN',
      'promotional_campaigns',
      campaignId,
      `${existingCampaignId ? 'Updated' : 'Created'} campaign ${parsed.code} (${parsed.discountPercent}% off up to ₹${parsed.maxDiscountInr}).`,
    );
    return {
      ...payload,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function adminTogglePromotionalCampaign(
  campaign: PromotionalCampaign,
): Promise<void> {
  const path = `promotional_campaigns/${campaign.campaignId}`;
  try {
    await updateDoc(doc(db, 'promotional_campaigns', campaign.campaignId), {
      active: !campaign.active,
      updatedAt: serverTimestamp(),
    });
    await writeAdminAuditLog(
      'TOGGLE_PROMO_CAMPAIGN',
      'promotional_campaigns',
      campaign.campaignId,
      `${!campaign.active ? 'Activated' : 'Paused'} campaign ${campaign.code}.`,
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export const DEFAULT_SYSTEM_SETTINGS: Omit<SystemSettingsRecord, 'updatedAt'> = {
  settingId: 'platform',
  defaultCity: 'Hyderabad',
  matchingWindowMinutes: 5,
  autoDispatchRadiusKm: 12,
  supportHelpline: '+91 40 4890 1122',
  allowNewRegistrations: true,
  maintenanceNotice: '',
  surgeEnabled: true,
  peakMorningBonusPercent: 12,
  peakEveningBonusPercent: 20,
  hitecGachibowliBonusPercent: 15,
  maxSurgeMultiplier: 1.6,
};

export async function fetchSystemSettings(): Promise<SystemSettingsRecord> {
  const path = 'system_settings/platform';
  try {
    const snap = await getDoc(doc(db, 'system_settings', 'platform'));
    if (!snap.exists()) {
      return DEFAULT_SYSTEM_SETTINGS;
    }
    return snap.data() as SystemSettingsRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function adminSaveSystemSettings(rawInput: unknown): Promise<SystemSettingsRecord> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Admin authentication required.');
  const parsed = systemSettingsSchema.parse(rawInput);
  const path = 'system_settings/platform';
  const payload = {
    settingId: 'platform' as const,
    ...parsed,
    updatedBy: actor.uid,
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'system_settings', 'platform'), payload);
    await writeAdminAuditLog(
      'UPDATE_SYSTEM_SETTINGS',
      'system_settings',
      'platform',
      `Updated platform settings: city=${parsed.defaultCity}, window=${parsed.matchingWindowMinutes}m, radius=${parsed.autoDispatchRadiusKm}km, registrations=${parsed.allowNewRegistrations}.`,
    );
    return {
      ...payload,
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function triggerCsvDownload(filename: string, headers: string[], rows: unknown[][]): void {
  const esc = sanitizeCsvCell;
  const csv = [
    headers.map(esc).join(','),
    ...rows.map((r) => r.map(esc).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBookingsReportCsv(bookings: BookingRecord[]): void {
  triggerCsvDownload(
    `DriveMithra-Bookings-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      'Booking Ref',
      'Date',
      'Time',
      'Category',
      'Pickup Area',
      'Pickup Address',
      'Vehicle',
      'Assigned Driver',
      'Status',
      'Payment Status',
      'Fare (INR)',
    ],
    bookings.map((b) => [
      b.bookingReference,
      b.bookingDate,
      b.pickupTime,
      b.bookingType,
      b.pickupArea || 'Hyderabad',
      b.pickupAddress,
      b.vehicleSummary,
      b.assignedDriverName || 'Unassigned',
      b.bookingStatus,
      b.paymentStatus,
      b.finalFare ?? b.estimatedFare,
    ]),
  );
}

/**
 * Exports customer-facing past trip summaries joined with matching invoice/payment
 * records as a formula-safe CSV file (zero OTPs, phone numbers, or gateway secrets).
 */
export function downloadCustomerTripsAndInvoicesCsv(
  bookings: BookingRecord[],
  payments: PaymentRecord[],
): void {
  const paymentByBookingId = new Map<string, PaymentRecord>();
  for (const p of payments) {
    if (!paymentByBookingId.has(p.bookingId)) {
      paymentByBookingId.set(p.bookingId, p);
    }
  }

  triggerCsvDownload(
    `DriveMithra-Trips-Invoices-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      'Booking Ref',
      'Invoice / Receipt #',
      'Date',
      'Time',
      'Package',
      'Pickup Area',
      'Pickup Address',
      'Destination',
      'Vehicle',
      'Assigned Chauffeur',
      'Duration (Hours)',
      'Booking Status',
      'Payment Status',
      'Payment Method',
      'Ride Subtotal (INR)',
      'Platform Fee (INR)',
      'GST (INR)',
      'Total Amount (INR)',
    ],
    bookings.map((b) => {
      const payment = paymentByBookingId.get(b.bookingId);
      const rideSubtotal = payment?.rideSubtotalInr ?? b.rideSubtotalInr ?? '';
      const platformFee = payment?.platformFeeInr ?? b.platformFeeInr ?? '';
      const gst = payment?.gstInr ?? b.gstInr ?? '';
      const total = payment?.amount ?? b.finalFare ?? b.estimatedFare;
      return [
        b.bookingReference,
        payment?.receiptNumber || b.receiptNumber || '',
        b.bookingDate,
        b.pickupTime,
        b.bookingType,
        b.pickupArea || 'Hyderabad',
        b.pickupAddress,
        b.destinationAddress || '',
        b.vehicleSummary,
        b.assignedDriverName || 'Unassigned',
        b.estimatedDurationHours,
        b.bookingStatus,
        b.paymentStatus,
        payment?.paymentMethod || (b.paymentStatus === 'paid' ? 'razorpay' : ''),
        rideSubtotal,
        platformFee,
        gst,
        total,
      ];
    }),
  );
}

export function downloadRevenueReportCsv(payments: PaymentRecord[]): void {
  triggerCsvDownload(
    `DriveMithra-Revenue-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      'Payment ID',
      'Booking Ref',
      'Receipt #',
      'Method',
      'Status',
      'Ride Subtotal (INR)',
      'Platform Fee (INR)',
      'GST (INR)',
      'Commission (INR)',
      'Driver Net (INR)',
      'Gross Amount (INR)',
    ],
    payments.map((p) => [
      p.paymentId,
      p.bookingReference,
      p.receiptNumber || '',
      p.paymentMethod || 'razorpay',
      p.paymentStatus,
      p.rideSubtotalInr,
      p.platformFeeInr,
      p.gstInr,
      p.platformCommissionInr,
      p.driverNetEarningsInr,
      p.amount,
    ]),
  );
}

export function downloadDriverPerformanceCsv(
  rows: {
    driverId: string;
    fullName: string;
    verificationStatus: string;
    availabilityStatus: string;
    assignedBookings: number;
    completedTrips: number;
    netEarningsInr: number;
    averageRating: number;
    reviewCount: number;
  }[],
): void {
  triggerCsvDownload(
    `DriveMithra-Driver-Performance-${new Date().toISOString().slice(0, 10)}.csv`,
    [
      'Driver ID',
      'Driver Name',
      'Verification',
      'Availability',
      'Assigned Trips',
      'Completed Trips',
      'Net Earnings (INR)',
      'Avg Rating',
      'Reviews',
    ],
    rows.map((r) => [
      r.driverId,
      r.fullName,
      r.verificationStatus,
      r.availabilityStatus,
      r.assignedBookings,
      r.completedTrips,
      r.netEarningsInr,
      r.averageRating,
      r.reviewCount,
    ]),
  );
}

// =========================================================================
// PHASE 10: NOTIFICATION CENTER, RECURRING BOOKINGS & TRIP QUICK MESSAGES
// =========================================================================

export async function markAllNotificationsRead(unreadIds: string[]): Promise<void> {
  const uniqueIds = Array.from(new Set(unreadIds.filter((id) => Boolean(id && id.trim())))).slice(
    0,
    100,
  );
  if (uniqueIds.length === 0) return;

  const batch = writeBatch(db);
  for (const id of uniqueIds) {
    batch.update(doc(db, 'notifications', id), { read: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `notifications/${uniqueIds[0]}`);
  }
}

export async function listCustomerRecurringBookings(
  customerId: string,
): Promise<RecurringBookingRecord[]> {
  try {
    const q = query(
      collection(db, 'recurring_bookings'),
      where('customerId', '==', customerId),
      limit(40),
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => d.data() as RecurringBookingRecord)
      .sort((a, b) => a.nextRunDate.localeCompare(b.nextRunDate));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'recurring_bookings');
  }
}

export interface CreateRecurringBookingInput {
  label: string;
  bookingType: BookingCategory;
  pickupAddress: string;
  pickupArea?: string;
  destinationAddress?: string;
  pickupTime: string;
  estimatedDurationHours: number;
  frequency: RecurringFrequency;
  daysOfWeek: number[];
  nextRunDate: string;
  preferredDriverId?: string;
  preferredDriverName?: string;
  specialInstructions?: string;
}

export async function createRecurringBooking(
  customerId: string,
  vehicle: CustomerVehicle,
  input: CreateRecurringBookingInput,
): Promise<RecurringBookingRecord> {
  const scheduleId = generateId('rec');
  const validDays = Array.from(
    new Set(input.daysOfWeek.filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)),
  ).slice(0, 7);
  if (validDays.length === 0) {
    throw new Error('Select at least one day of the week.');
  }

  const vehicleSummary = `${vehicle.brand} ${vehicle.model} (${vehicle.transmissionType === 'automatic' ? 'Auto' : 'Manual'})`.slice(
    0,
    120,
  );

  const payload = {
    scheduleId,
    customerId,
    label: input.label.trim().slice(0, 80),
    vehicleId: vehicle.vehicleId,
    vehicleSummary,
    bookingType: input.bookingType,
    pickupAddress: input.pickupAddress.trim().slice(0, 300),
    ...(input.pickupArea?.trim() ? { pickupArea: input.pickupArea.trim().slice(0, 80) } : {}),
    ...(input.destinationAddress?.trim()
      ? { destinationAddress: input.destinationAddress.trim().slice(0, 300) }
      : {}),
    pickupTime: input.pickupTime.trim().slice(0, 16),
    estimatedDurationHours: Math.max(1, Math.min(24, Number(input.estimatedDurationHours) || 4)),
    frequency: input.frequency,
    daysOfWeek: validDays,
    nextRunDate: input.nextRunDate.trim().slice(0, 20),
    ...(input.preferredDriverId?.trim()
      ? { preferredDriverId: input.preferredDriverId.trim() }
      : {}),
    ...(input.preferredDriverName?.trim()
      ? { preferredDriverName: input.preferredDriverName.trim().slice(0, 100) }
      : {}),
    ...(input.specialInstructions?.trim()
      ? { specialInstructions: input.specialInstructions.trim().slice(0, 300) }
      : {}),
    status: 'active' as RecurringScheduleStatus,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const path = `recurring_bookings/${scheduleId}`;
  try {
    await setDoc(doc(db, 'recurring_bookings', scheduleId), payload);
    return payload as unknown as RecurringBookingRecord;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateRecurringBooking(
  scheduleId: string,
  updates: Partial<
    Pick<
      RecurringBookingRecord,
      | 'status'
      | 'nextRunDate'
      | 'lastBookedBookingId'
      | 'lastBookedAtMs'
      | 'pickupTime'
      | 'estimatedDurationHours'
      | 'label'
      | 'specialInstructions'
    >
  >,
): Promise<void> {
  const path = `recurring_bookings/${scheduleId}`;
  const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.status === 'active' || updates.status === 'paused') patch.status = updates.status;
  if (typeof updates.nextRunDate === 'string') patch.nextRunDate = updates.nextRunDate.trim().slice(0, 20);
  if (typeof updates.lastBookedBookingId === 'string' && updates.lastBookedBookingId.trim()) {
    patch.lastBookedBookingId = updates.lastBookedBookingId.trim();
  }
  if (typeof updates.lastBookedAtMs === 'number' && Number.isFinite(updates.lastBookedAtMs)) {
    patch.lastBookedAtMs = updates.lastBookedAtMs;
  }
  if (typeof updates.pickupTime === 'string' && updates.pickupTime.trim()) {
    patch.pickupTime = updates.pickupTime.trim().slice(0, 16);
  }
  if (typeof updates.estimatedDurationHours === 'number') {
    patch.estimatedDurationHours = Math.max(1, Math.min(24, updates.estimatedDurationHours));
  }
  if (typeof updates.label === 'string' && updates.label.trim().length >= 2) {
    patch.label = updates.label.trim().slice(0, 80);
  }
  if (typeof updates.specialInstructions === 'string') {
    patch.specialInstructions = updates.specialInstructions.trim().slice(0, 300);
  }

  try {
    await updateDoc(doc(db, 'recurring_bookings', scheduleId), patch);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteRecurringBooking(scheduleId: string): Promise<void> {
  const path = `recurring_bookings/${scheduleId}`;
  try {
    await deleteDoc(doc(db, 'recurring_bookings', scheduleId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function subscribeTripMessages(
  bookingId: string,
  onData: (messages: TripMessageRecord[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const q = query(
    collection(db, 'bookings', bookingId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(40),
  );
  return onSnapshot(
    q,
    (snap) => {
      onData(snap.docs.map((d) => d.data() as TripMessageRecord));
    },
    (error) => {
      if (onError) {
        onError(error instanceof Error ? error : new Error('Unable to load trip messages.'));
      }
    },
  );
}

export async function sendTripQuickMessage(
  booking: BookingRecord,
  senderUid: string,
  senderRole: 'customer' | 'driver',
  senderLabel: string,
  templateKey: string,
  text: string,
): Promise<TripMessageRecord> {
  const messageId = generateId('msg');
  const cleanLabel = senderLabel.trim().slice(0, 60) || (senderRole === 'driver' ? 'Chauffeur' : 'Customer');
  const cleanKey = templateKey.trim().slice(0, 48) || 'quick_update';
  const cleanText = text.trim().slice(0, 160);

  const payload = {
    messageId,
    bookingId: booking.bookingId,
    senderUid,
    senderRole,
    senderLabel: cleanLabel,
    templateKey: cleanKey,
    text: cleanText,
    createdAt: serverTimestamp(),
  };

  const path = `bookings/${booking.bookingId}/messages/${messageId}`;
  try {
    await setDoc(doc(db, 'bookings', booking.bookingId, 'messages', messageId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  const recipientUid = senderRole === 'customer' ? booking.assignedDriverId : booking.customerId;
  if (recipientUid) {
    await createBookingNotification(
      recipientUid,
      booking.bookingId,
      `Trip Update · ${booking.bookingReference}`,
      `${cleanLabel}: ${cleanText}`,
      {
        category: 'trip',
        dedupeKey: `msg_${booking.bookingId}_${messageId}`,
      },
    );
  }

  return payload as unknown as TripMessageRecord;
}

export async function listCustomerDriverTips(customerId: string): Promise<DriverTipRecord[]> {
  try {
    const q = query(
      collection(db, 'driver_tips'),
      where('customerId', '==', customerId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DriverTipRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'driver_tips');
  }
}

export async function listDriverReceivedTips(driverId: string): Promise<DriverTipRecord[]> {
  try {
    const q = query(
      collection(db, 'driver_tips'),
      where('driverId', '==', driverId),
      limit(100),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DriverTipRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'driver_tips');
  }
}

export async function submitDriverTip(
  booking: BookingRecord,
  customerName: string,
  amountInr: number,
  note?: string,
): Promise<DriverTipRecord> {
  const actor = auth.currentUser;
  if (!actor) throw new Error('Sign in required to send a tip.');
  if (!booking.assignedDriverId || !booking.assignedDriverName) {
    throw new Error('No chauffeur is assigned to this trip.');
  }
  const rounded = Math.round(amountInr);
  if (!Number.isFinite(rounded) || rounded < 10 || rounded > 5000) {
    throw new Error('Tip amount must be between ₹10 and ₹5,000.');
  }

  const tipId = `tip_${booking.bookingId}`;
  const cleanNote = (note ?? '').trim().slice(0, 200);
  const payload = {
    tipId,
    bookingId: booking.bookingId,
    bookingReference: booking.bookingReference.slice(0, 32),
    customerId: actor.uid,
    customerName: (customerName.trim() || 'DriveMithra Customer').slice(0, 100),
    driverId: booking.assignedDriverId,
    driverName: booking.assignedDriverName.slice(0, 100),
    amountInr: rounded,
    ...(cleanNote ? { note: cleanNote } : {}),
    status: 'recorded' as const,
    createdAt: serverTimestamp(),
  };

  const path = `driver_tips/${tipId}`;
  try {
    await setDoc(doc(db, 'driver_tips', tipId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await createBookingNotification(
    booking.assignedDriverId,
    booking.bookingId,
    `Tip Received · ₹${rounded} (${booking.bookingReference})`,
    `${payload.customerName} added a ₹${rounded} digital tip${cleanNote ? `: "${cleanNote}"` : '.'}`,
    {
      category: 'payment',
      dedupeKey: `tip_${booking.bookingId}`,
    },
  );

  return payload as unknown as DriverTipRecord;
}

export async function adminListDriverTips(): Promise<DriverTipRecord[]> {
  try {
    const q = query(collection(db, 'driver_tips'), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as DriverTipRecord);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'driver_tips');
  }
}

export function downloadFinanceReconciliationCsv(summary: {
  grossBookingValueInr: number;
  capturedGrossInr: number;
  platformCommissionInr: number;
  platformFeesInr: number;
  actualPlatformRevenueInr: number;
  gstCollectedInr: number;
  driverNetPoolInr: number;
  digitalTipsTotalInr: number;
  digitalTipsCount: number;
  payoutsPendingInr: number;
  payoutsProcessedInr: number;
  unsettledDriverBalanceInr: number;
  unpaidCompletedCount: number;
  refundedTotalInr: number;
  ledgerDiscrepanciesCount: number;
  reconciliationHealth: string;
}): void {
  triggerCsvDownload(
    `DriveMithra-Finance-Reconciliation-${new Date().toISOString().slice(0, 10)}.csv`,
    ['Line Item', 'Amount / Count', 'Notes'],
    [
      ['Gross Booking Value (GBV)', summary.grossBookingValueInr, 'Customer booking volume (not profit)'],
      ['Captured Razorpay Gross', summary.capturedGrossInr, 'Settled customer payments'],
      ['Platform Commission Revenue', summary.platformCommissionInr, 'Commission share'],
      ['Platform Convenience Fees', summary.platformFeesInr, 'Booking platform fee'],
      ['Actual Platform Revenue', summary.actualPlatformRevenueInr, 'Commission + platform fees'],
      ['GST Pass-Through Collected', summary.gstCollectedInr, 'Tax liability collected'],
      ['Driver Net Earnings Pool', summary.driverNetPoolInr, 'Payable chauffeur pool'],
      ['Chauffeur Digital Tips (INR)', summary.digitalTipsTotalInr, '100% chauffeur, 0% commission'],
      ['Digital Tips Count', summary.digitalTipsCount, 'Recorded post-trip tips'],
      ['Pending Driver Payouts', summary.payoutsPendingInr, 'Requested or approved'],
      ['Processed Driver Payouts', summary.payoutsProcessedInr, 'Completed settlements'],
      ['Unsettled Driver Balance', summary.unsettledDriverBalanceInr, 'Net pool minus processed payouts'],
      ['Refunded Customer Payments', summary.refundedTotalInr, 'Completed refunds'],
      ['Unpaid Completed Trips', summary.unpaidCompletedCount, 'Audit count'],
      ['Ledger Math Discrepancies', summary.ledgerDiscrepanciesCount, 'Captured payments > INR 1 diff'],
      ['Reconciliation Health', summary.reconciliationHealth, 'balanced or attention'],
    ],
  );
}

export async function adminSettleDriverTip(tip: DriverTipRecord): Promise<void> {
  const path = `driver_tips/${tip.tipId}`;
  try {
    await updateDoc(doc(db, 'driver_tips', tip.tipId), {
      status: 'settled',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await Promise.all([
    writeAdminAuditLog(
      'SETTLE_DRIVER_TIP',
      'driver_tips',
      tip.tipId,
      `Settled digital tip of ₹${tip.amountInr} for ${tip.driverName} (${tip.bookingReference}).`,
    ),
    createBookingNotification(
      tip.driverId,
      tip.bookingId,
      `Tip Settled · ₹${tip.amountInr} (${tip.bookingReference})`,
      `Your ₹${tip.amountInr} customer appreciation tip has been marked settled.`,
      {
        category: 'payment',
        dedupeKey: `tip_settled_${tip.tipId}`,
      },
    ),
  ]);
}

export async function adminSettleDriverTipsBatch(
  driverId: string,
  driverName: string,
  tips: DriverTipRecord[],
): Promise<void> {
  const pending = tips.filter((t) => t.status === 'recorded');
  if (pending.length === 0) return;

  const batch = writeBatch(db);
  for (const tip of pending) {
    batch.update(doc(db, 'driver_tips', tip.tipId), { status: 'settled' });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'driver_tips');
  }

  const totalInr = pending.reduce((sum, t) => sum + (Number(t.amountInr) || 0), 0);
  await Promise.all([
    writeAdminAuditLog(
      'SETTLE_DRIVER_TIPS_BATCH',
      'driver_tips',
      driverId,
      `Settled ${pending.length} digital tip(s) totaling ₹${totalInr} for ${driverName}.`,
    ),
    createBookingNotification(
      driverId,
      pending[0]!.bookingId,
      `Tips Settled · ₹${totalInr}`,
      `${pending.length} digital appreciation tip(s) totaling ₹${totalInr} have been marked settled.`,
      {
        category: 'payment',
        dedupeKey: `tip_batch_settled_${driverId}_${pending.map((t) => t.bookingId).join('_').slice(0, 80)}`,
      },
    ),
  ]);
}



