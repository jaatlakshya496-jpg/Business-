interface ReferralApplication {
  id: string;
  email?: string;
  mobile?: string;
  status?: string;
  referredByApplicationId?: string;
  referralRewardCreditedAt?: string;
}

export function shouldCreditReferralReward(
  applicant: ReferralApplication,
  referrer: ReferralApplication | null | undefined,
  applications: ReferralApplication[]
): boolean {
  if (
    applicant.status !== 'Approved' ||
    !applicant.referredByApplicationId ||
    !referrer ||
    applicant.referralRewardCreditedAt ||
    applicant.id === referrer.id
  ) {
    return false;
  }

  const email = String(applicant.email || '').trim().toLowerCase();
  const mobile = String(applicant.mobile || '').replace(/\D/g, '');
  return !applications.some(application =>
    application.id !== applicant.id &&
    application.status === 'Approved' &&
    Boolean(application.referralRewardCreditedAt) &&
    (
      (email && String(application.email || '').trim().toLowerCase() === email) ||
      (mobile && String(application.mobile || '').replace(/\D/g, '') === mobile)
    )
  );
}
