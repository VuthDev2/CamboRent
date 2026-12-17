export type UserRole = 'customer' | 'admin' | 'store_owner';

export interface User {
  _id: string;
  name: string;
  email: string;
  phone: string;
  role: UserRole;
  avatar?: string;
  isActive?: boolean;
  emailVerified?: boolean;
  createdAt: string;
}
