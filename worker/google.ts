/* Profile shape returned after Supabase Auth verifies a Google sign-in. */
export interface GoogleProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}
