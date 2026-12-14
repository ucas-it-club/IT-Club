# Forms are checked on the server

Status: accepted

A form (#57) has a public link, `/f/<slug>`. The browser only hints at problems; the `club_submit_form` RPC checks every answer and names the question it refused.

## Consequences

- Submissions go through the `submit-form` Edge Function. It adds the visitor's IP, which a browser must not be trusted to send. The IP comes from `cf-connecting-ip`, the same source the Site Feedback RPC uses.
- `club_form_attempt` counts the attempt in its own call before the submission. A refused submission still counts against the rate limit.
- A hidden honeypot field catches bots. It is hidden from people and from assistive technology.
