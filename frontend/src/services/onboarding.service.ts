import { api, upload } from './api-client';
import { uploadDirect, type UploadRef } from './direct-upload';
import type { ApiResponse, CandidateType, CompanyType, OnboardingStatus, OtpData } from '@/types/api';

/** What the client's answer page shows. status: submitted (waiting) / verified (yes) / rejected (no). */
export interface AttestationView {
  freelancer: string;
  client_name: string;
  status: 'submitted' | 'verified' | 'rejected';
  answered: boolean;
}

export type IdentityStart = { url: string; session: string; expires_in_seconds: number } | { url: null; status: OnboardingStatus };

/** Upload steps of POST /onboarding/documents/:step */
export type DocStep = 'institution' | 'employment' | 'resume_docs' | 'case_studies' | 'resume' | 'company_registration';

export const onboardingService = {
  status: () => api<OnboardingStatus>('GET', '/onboarding/status'),
  candidateType: (candidate_type: CandidateType) => api<OnboardingStatus>('POST', '/onboarding/candidate-type', { candidate_type }),
  companyType: (company_type: CompanyType) => api<OnboardingStatus>('POST', '/onboarding/company-type', { company_type }),
  /**
   * The files of one step. Each goes straight to Cloudinary (services/direct-upload.ts), then the backend gets what
   * Cloudinary answered; as form-data only when Cloudinary isn't set up. onProgress: 0–100 while the files go up
   * (then the server checks and saves them). extra: doc_type / business_type.
   */
  async documents(step: DocStep, files: File[], extra: Record<string, string>, onProgress?: (percent: number) => void) {
    type Answer = OnboardingStatus & { allowed_types?: string[] };
    const total = files.reduce((sum, f) => sum + f.size, 0) || 1;
    let done = 0;
    const refs: UploadRef[] = [];
    for (const file of files) {
      const up = await uploadDirect(`/onboarding/documents/${step}/upload-signature`, file, (pct) =>
        onProgress?.(Math.round(((done + (file.size * pct) / 100) / total) * 100)));
      if ('fallback' in up) {
        const fd = new FormData();
        files.forEach((f) => fd.append('files', f));
        Object.entries(extra).forEach(([k, v]) => fd.append(k, v));
        return upload<Answer>(`/onboarding/documents/${step}`, fd, onProgress);
      }
      if ('error' in up) return up.error as ApiResponse<Answer>;
      refs.push(up.ref);
      done += file.size;
    }
    return api<Answer>('POST', `/onboarding/documents/${step}`, { ...extra, files: refs });
  },
  /** Aadhaar through DigiLocker: the link to open. url null = verified already (or no provider in development). */
  identityStart: () => api<IdentityStart>('POST', '/onboarding/identity/start'),
  /** Back from DigiLocker, with the session identityStart answered: did they share their Aadhaar? */
  identityComplete: (session: string) => api<OnboardingStatus>('POST', '/onboarding/identity/complete', { session }),
  clientAttestation: (client_name: string, client_email: string) =>
    api<OnboardingStatus>('POST', '/onboarding/client-attestation', { client_name, client_email }),
  /** The freelancer's client (no login), from the emailed link: who named them, and whether they answered. */
  attestation: (token: string) => api<AttestationView>('GET', '/onboarding/client-attestation/answer?token=' + encodeURIComponent(token)),
  answerAttestation: (token: string, answer: 'yes' | 'no') =>
    api<AttestationView>('POST', '/onboarding/client-attestation/answer', { token, answer }),
  domain: (domain: string) => api<OnboardingStatus>('POST', '/onboarding/domain', { domain }),
  workEmailSendCode: (work_email: string) => api<OtpData>('POST', '/onboarding/work-email/send-code', { work_email }),
  workEmailVerify: (work_email: string, otp: string) => api<OnboardingStatus>('POST', '/onboarding/work-email/verify', { work_email, otp }),
  enterApp: () => api<OnboardingStatus>('POST', '/onboarding/enter-app'),
  submit: () => api<OnboardingStatus & { missing_steps?: string[] }>('POST', '/onboarding/submit'),
};
