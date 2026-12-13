import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  onAuthStateChanged,
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  type ConfirmationResult,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import {
  checkAdminDoc,
  fetchUserProfile,
  registerCustomerAccount,
  registerDriverAccount,
} from '../services/firestore';
import type { UserProfile, UserRole } from '../types/domain';

const BOOTSTRAP_ADMIN_EMAIL = 'tharurs990@gmail.com';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  activePortal: UserRole | 'onboarding' | null;
  setActivePortal: (portal: UserRole | 'onboarding' | null) => void;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  sendPhoneOtp: (phoneNumberE164: string, containerId: string) => Promise<void>;
  verifyPhoneOtp: (code: string) => Promise<void>;
  resetPhoneOtp: () => void;
  otpSent: boolean;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  completeCustomerOnboarding: (input: {
    fullName: string;
    phoneNumber: string;
    city: string;
    defaultAddress: string;
  }) => Promise<void>;
  completeDriverOnboarding: (input: {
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
  }) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function normalizeIndianPhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (input.trim().startsWith('+') && digits.length >= 10) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  return `+${digits}`;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [activePortal, setActivePortal] = useState<UserRole | 'onboarding' | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const loadIdentity = useCallback(async (user: FirebaseUser | null) => {
    if (!user) {
      setUserProfile(null);
      setIsAdmin(false);
      setActivePortal(null);
      return;
    }

    const [profile, hasAdminDoc] = await Promise.all([
      fetchUserProfile(user.uid),
      checkAdminDoc(user.uid),
    ]);

    const bootstrapMatch =
      user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && Boolean(user.emailVerified);
    const adminAuthorized =
      hasAdminDoc ||
      bootstrapMatch ||
      profile?.role === 'admin' ||
      profile?.role === 'super_admin';

    setUserProfile(profile);
    setIsAdmin(adminAuthorized);

    if (profile) {
      setActivePortal(profile.role);
    } else if (adminAuthorized) {
      // Let admin see the portal selector on WelcomeAuthPage or switch cleanly
      setActivePortal('onboarding');
    } else {
      setActivePortal('onboarding');
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      try {
        await loadIdentity(user);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Unable to load account profile.');
      } finally {
        setAuthReady(true);
      }
    });
    return unsubscribe;
  }, [loadIdentity]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      setAuthError(msg);
      throw err;
    }
  }, []);

  const sendPhoneOtp = useCallback(async (rawPhone: string, containerId: string) => {
    setAuthError(null);
    const e164 = normalizeIndianPhone(rawPhone);
    if (!/^\+\d{10,15}$/.test(e164)) {
      const msg = 'Enter a valid 10-digit Indian mobile number (e.g. 9849012345).';
      setAuthError(msg);
      throw new Error(msg);
    }

    try {
      if (recaptchaRef.current) {
        recaptchaRef.current.clear();
        recaptchaRef.current = null;
      }
      const verifier = new RecaptchaVerifier(auth, containerId, {
        size: 'invisible',
      });
      recaptchaRef.current = verifier;
      const result = await signInWithPhoneNumber(auth, e164, verifier);
      confirmationRef.current = result;
      setOtpSent(true);
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      let msg = err instanceof Error ? err.message : 'Could not send OTP.';
      if (code === 'auth/operation-not-allowed' || code === 'auth/billing-not-enabled') {
        msg =
          'Phone OTP requires enabling the Phone Sign-In provider in Firebase Console (Authentication -> Sign-in method -> Phone, or adding test phone numbers). You can also use Google Sign-In immediately.';
      } else if (code === 'auth/too-many-requests') {
        msg = 'Too many OTP attempts. Please wait a few minutes or use Google Sign-In.';
      }
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const verifyPhoneOtp = useCallback(async (code: string) => {
    setAuthError(null);
    if (!confirmationRef.current) {
      throw new Error('Request an OTP code first.');
    }
    try {
      await confirmationRef.current.confirm(code.trim());
      setOtpSent(false);
      confirmationRef.current = null;
    } catch {
      const msg = 'Invalid or expired OTP code. Please check and try again.';
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const resetPhoneOtp = useCallback(() => {
    setOtpSent(false);
    confirmationRef.current = null;
    setAuthError(null);
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    setOtpSent(false);
    confirmationRef.current = null;
    await firebaseSignOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    await loadIdentity(auth.currentUser);
  }, [loadIdentity]);

  const completeCustomerOnboarding = useCallback(
    async (input: {
      fullName: string;
      phoneNumber: string;
      city: string;
      defaultAddress: string;
    }) => {
      if (!auth.currentUser) throw new Error('You must sign in first.');
      await registerCustomerAccount(
        auth.currentUser.uid,
        auth.currentUser.email ?? '',
        auth.currentUser.phoneNumber ?? '',
        input,
      );
      await loadIdentity(auth.currentUser);
      setActivePortal('customer');
    },
    [loadIdentity],
  );

  const completeDriverOnboarding = useCallback(
    async (input: {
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
    }) => {
      if (!auth.currentUser) throw new Error('You must sign in first.');
      await registerDriverAccount(
        auth.currentUser.uid,
        auth.currentUser.email ?? '',
        auth.currentUser.phoneNumber ?? '',
        input,
      );
      await loadIdentity(auth.currentUser);
      setActivePortal('driver');
    },
    [loadIdentity],
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        isAdmin,
        activePortal,
        setActivePortal,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        sendPhoneOtp,
        verifyPhoneOtp,
        resetPhoneOtp,
        otpSent,
        signOut,
        refreshProfile,
        completeCustomerOnboarding,
        completeDriverOnboarding,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
