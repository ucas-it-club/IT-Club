# Applicant email verification

Before enabling registration, apply the member read restrictions in #186 and verify that a signed-in applicant cannot read private member records.

Use [club-otp.html](../supabase/templates/club-otp.html) for both email bodies. Suggested subject: UCAS IT Club | رمز التحقق من بريدك الإلكتروني. Check that the public /favicon.png is available before sending.

In Supabase Auth, enable email confirmation, configure custom SMTP and choose an email OTP length of 6 to 10 digits. In both the Confirm signup and Magic Link templates, show `{{ .Token }}` instead of a confirmation link. Check other flows sharing these templates before rollout. Keep the exact approved /admin and /en/admin URLs in the redirect list for link-based flows. This form verifies codes directly.

On staging, use a new mailbox and an existing test account. Verify that an incorrect or expired code stays on the code screen. Resend a code, verify it and check that no dashboard opens before saving. Test mismatched passwords, then save and sign in with the new password. For an existing account this changes its password. Confirm that the previous password fails and that registration grants no new roles. Repeat in Arabic and English.

The temporary verification session lives in memory. Reloading requires a new code. Supabase issues a session at OTP verification, so enforce all authorization in the database regardless of the visible form step.
