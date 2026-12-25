export interface VerifiedCustomer {
  id: string;
  email: string;
  fullName: string;
  emailVerified: boolean;
}

export interface CustomerApplicationOwner {
  email: string;
}

export function isVerifiedApplicationOwner(
  customer: VerifiedCustomer | null | undefined,
  application: CustomerApplicationOwner | null | undefined
): boolean {
  return Boolean(
    customer?.emailVerified &&
      customer.email.trim() &&
      application?.email.trim() &&
      customer.email.trim().toLowerCase() === application.email.trim().toLowerCase()
  );
}
