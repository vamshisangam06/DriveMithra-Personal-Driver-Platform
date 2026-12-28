import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  onAuthStateChanged,
  RecaptchaVerifier,
  sendEmailVerification,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPhoneNumber,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
  type ConfirmationResult,
  type User as FirebaseUser,
} from 'firebase/auth';
import { auth, googleProvider } from '../firebase/config';
import {
  fetchAdminAccessDoc,
  fetchUserProfile,
  registerCustomerAccount,
  registerDriverAccount,
} from '../services/firestore';
import type {
  PortalWorkspaceId,
  StaffAccessRecord,
  StaffPermission,
  UserProfile,
} from '../types/domain';
import { isPrivilegedWorkspace, resolveAccessRights } from '../utils/rbac';

const BOOTSTRAP_ADMIN_EMAIL = (
  import.meta.env.VITE_BOOTSTRAP_ADMIN_EMAIL || 'tharurs990@gmail.com'
)
  .trim()
  .toLowerCase();
const EMAIL_LINK_STORAGE_KEY = 'drivemithra_pending_email_signin';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: FirebaseUser | null;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  staffAccess: StaffAccessRecord | null;
  allowedWorkspaces: Exclude<PortalWorkspaceId, 'onboarding'>[];
  staffPermissions: StaffPermission[];
  roleLabel: string;
  hasWorkspaceAccess: (workspace: Exclude<PortalWorkspaceId, 'onboarding'>) => boolean;
  hasPermission: (permission: StaffPermission) => boolean;
  needsEmailVerification: boolean;
  activePortal: PortalWorkspaceId | null;
  setActivePortal: (portal: PortalWorkspaceId | null) => void;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (fullName: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  sendEmailMagicLink: (email: string) => Promise<void>;
  completeEmailMagicLink: (email: string) => Promise<void>;
  pendingEmailLinkCompletion: boolean;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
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

function mapFirebaseAuthError(err: unknown, fallback: string, providerLabel?: string): string {
  const code = (err as { code?: string })?.code ?? '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return `${providerLabel || 'This sign-in method'} is not enabled yet in Firebase Console. Enable it under Authentication -> Sign-in method, or use Google Sign-In right away.`;
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact DriveMithra Operations for assistance.';
    case 'auth/user-not-found':
    case 'auth/wrong-password':
    case 'auth/invalid-credential':
      return 'Incorrect email or password. Double-check your credentials or reset your password.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Use a stronger password with at least 6 characters.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes before trying again or use Google Sign-In.';
    case 'auth/popup-closed-by-user':
      return 'Google sign-in window was closed before completing authentication.';
    case 'auth/popup-blocked':
      return 'Browser blocked the sign-in popup. Allow popups for this site or use Email / Mobile OTP.';
    case 'auth/unauthorized-domain': {
      const host = typeof window !== 'undefined' ? window.location.hostname : 'this domain';
      return `Domain "${host}" is not authorized in Firebase Authentication. Add "${host}" under Firebase Console -> Authentication -> Settings -> Authorized domains.`;
    }
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'This sign-in link has expired or already been used. Request a fresh link.';
    default:
      return err instanceof Error ? err.message : fallback;
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [staffAccess, setStaffAccess] = useState<StaffAccessRecord | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [allowedWorkspaces, setAllowedWorkspaces] = useState<
    Exclude<PortalWorkspaceId, 'onboarding'>[]
  >([]);
  const [staffPermissions, setStaffPermissions] = useState<StaffPermission[]>([]);
  const [roleLabel, setRoleLabel] = useState('User');
  const [isAdmin, setIsAdmin] = useState(false);
  const [activePortal, setActivePortal] = useState<PortalWorkspaceId | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [otpSent, setOtpSent] = useState(false);
  const [pendingEmailLinkCompletion, setPendingEmailLinkCompletion] = useState(false);

  const confirmationRef = useRef<ConfirmationResult | null>(null);
  const recaptchaRef = useRef<RecaptchaVerifier | null>(null);

  const loadIdentity = useCallback(async (user: FirebaseUser | null) => {
    if (!user) {
      setUserProfile(null);
      setStaffAccess(null);
      setIsSuperAdmin(false);
      setAllowedWorkspaces([]);
      setStaffPermissions([]);
      setRoleLabel('User');
      setIsAdmin(false);
      setActivePortal(null);
      return;
    }

    const verifiedIdentity = Boolean(user.emailVerified || user.phoneNumber);
    if (!verifiedIdentity) {
      setUserProfile(null);
      setStaffAccess(null);
      setIsSuperAdmin(false);
      setAllowedWorkspaces([]);
      setStaffPermissions([]);
      setRoleLabel('Unverified');
      setIsAdmin(false);
      setActivePortal('onboarding');
      return;
    }

    const [profile, adminDoc] = await Promise.all([
      fetchUserProfile(user.uid),
      fetchAdminAccessDoc(user.uid),
    ]);

    const superAdminMatch =
      user.email?.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL && Boolean(user.emailVerified);

    // Derive privileges ONLY from verified Super Admin email or active /admins/{uid} doc.
    // Never trust user-editable profile.role for privileged workspace access.
    const access = resolveAccessRights({
      isSuperAdmin: superAdminMatch,
      staffAccess: adminDoc,
      registeredRole: profile?.role ?? null,
    });

    setUserProfile(profile);
    setStaffAccess(adminDoc);
    setIsSuperAdmin(superAdminMatch);
    setAllowedWorkspaces(access.allowedWorkspaces);
    setStaffPermissions(access.permissions);
    setRoleLabel(access.roleLabel);
    setIsAdmin(access.hasPrivilegedAccess);

    if (superAdminMatch) {
      setActivePortal('admin');
    } else if (access.hasPrivilegedAccess) {
      const firstPriv = access.allowedWorkspaces.find((ws) => isPrivilegedWorkspace(ws));
      setActivePortal(firstPriv ?? 'onboarding');
    } else if (profile && (profile.role === 'customer' || profile.role === 'driver')) {
      setActivePortal(profile.role);
    } else {
      setActivePortal('onboarding');
    }
  }, []);

  // Automatically complete passwordless Email Link sign-in when returning from inbox
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const href = window.location.href;
    if (!isSignInWithEmailLink(auth, href)) return;

    const storedEmail = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
    if (!storedEmail) {
      setPendingEmailLinkCompletion(true);
      return;
    }

    signInWithEmailLink(auth, storedEmail, href)
      .then(() => {
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
        window.history.replaceState({}, '', window.location.pathname);
        setPendingEmailLinkCompletion(false);
      })
      .catch((err) => {
        setAuthError(mapFirebaseAuthError(err, 'Could not complete email link sign-in.', 'Email Link'));
        setPendingEmailLinkCompletion(false);
      });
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
      const msg = mapFirebaseAuthError(err, 'Google sign-in failed.', 'Google Sign-In');
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      const msg = 'Enter both your email address and password.';
      setAuthError(msg);
      throw new Error(msg);
    }
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Could not sign in with email and password.', 'Email & Password');
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const signUpWithEmail = useCallback(async (fullName: string, email: string, password: string) => {
    setAuthError(null);
    const cleanName = fullName.trim();
    const cleanEmail = email.trim();
    if (cleanName.length < 2) {
      const msg = 'Enter your full name (at least 2 characters).';
      setAuthError(msg);
      throw new Error(msg);
    }
    if (!cleanEmail) {
      const msg = 'Enter a valid email address.';
      setAuthError(msg);
      throw new Error(msg);
    }
    if (password.length < 6) {
      const msg = 'Password must be at least 6 characters long.';
      setAuthError(msg);
      throw new Error(msg);
    }

    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanName });
      await sendEmailVerification(cred.user);
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Could not create your account.', 'Email & Password');
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const sendPasswordReset = useCallback(async (email: string) => {
    setAuthError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      const msg = 'Enter the email address for your DriveMithra account.';
      setAuthError(msg);
      throw new Error(msg);
    }
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Unable to send password reset email.', 'Email & Password');
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const sendEmailMagicLink = useCallback(async (email: string) => {
    setAuthError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      const msg = 'Enter your email address to receive a sign-in link.';
      setAuthError(msg);
      throw new Error(msg);
    }
    try {
      await sendSignInLinkToEmail(auth, cleanEmail, {
        url: window.location.origin,
        handleCodeInApp: true,
      });
      if (typeof window !== 'undefined') {
        window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, cleanEmail);
      }
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Unable to send sign-in link.', 'Email Link (Passwordless)');
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const completeEmailMagicLink = useCallback(async (email: string) => {
    setAuthError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      const msg = 'Enter the email address where you received the sign-in link.';
      setAuthError(msg);
      throw new Error(msg);
    }
    try {
      await signInWithEmailLink(auth, cleanEmail, window.location.href);
      if (typeof window !== 'undefined') {
        window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
        window.history.replaceState({}, '', window.location.pathname);
      }
      setPendingEmailLinkCompletion(false);
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Could not verify the sign-in link.', 'Email Link');
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    setAuthError(null);
    if (!auth.currentUser) {
      throw new Error('Sign in first to request a verification email.');
    }
    try {
      await sendEmailVerification(auth.currentUser);
    } catch (err) {
      const msg = mapFirebaseAuthError(err, 'Could not resend verification email.');
      setAuthError(msg);
      throw new Error(msg);
    }
  }, []);

  const refreshVerificationStatus = useCallback(async (): Promise<boolean> => {
    setAuthError(null);
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    await auth.currentUser.getIdToken(true);
    const refreshed = auth.currentUser;
    setFirebaseUser(refreshed);
    if (refreshed.emailVerified || refreshed.phoneNumber) {
      await loadIdentity(refreshed);
      return true;
    }
    return false;
  }, [loadIdentity]);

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
      const msg = mapFirebaseAuthError(err, 'Could not send OTP.', 'Phone OTP');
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

  const needsEmailVerification = Boolean(
    firebaseUser && !firebaseUser.emailVerified && !firebaseUser.phoneNumber,
  );

  const hasWorkspaceAccess = useCallback(
    (workspace: Exclude<PortalWorkspaceId, 'onboarding'>) =>
      isSuperAdmin || allowedWorkspaces.includes(workspace),
    [isSuperAdmin, allowedWorkspaces],
  );

  const hasPermission = useCallback(
    (permission: StaffPermission) =>
      isSuperAdmin || staffPermissions.includes(permission),
    [isSuperAdmin, staffPermissions],
  );

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        userProfile,
        isAdmin,
        isSuperAdmin,
        staffAccess,
        allowedWorkspaces,
        staffPermissions,
        roleLabel,
        hasWorkspaceAccess,
        hasPermission,
        needsEmailVerification,
        activePortal,
        setActivePortal,
        authError,
        clearAuthError: () => setAuthError(null),
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        sendEmailMagicLink,
        completeEmailMagicLink,
        pendingEmailLinkCompletion,
        resendVerificationEmail,
        refreshVerificationStatus,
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
