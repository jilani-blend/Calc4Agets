const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Server-side validation for POST /api/enquiries (PRD R1.1/R1.2, LLD section 4).
// Returns { errors } with a field map, or { value } with trimmed input.
export function validateEnquiry(input = {}) {
  const text = (v) => (typeof v === 'string' ? v.trim() : '');
  const value = {
    name: text(input.name),
    email: text(input.email),
    phone: text(input.phone),
    company: text(input.company),
    message: text(input.message),
    website: text(input.website), // honeypot
  };
  const errors = {};
  if (!value.name) errors.name = 'Name is required.';
  else if (value.name.length > 200) errors.name = 'Name must be at most 200 characters.';
  if (!value.email) errors.email = 'Email is required.';
  else if (value.email.length > 254 || !EMAIL.test(value.email)) errors.email = 'Enter a valid email address.';
  if (value.phone.length > 50) errors.phone = 'Phone must be at most 50 characters.';
  if (value.company.length > 200) errors.company = 'Company must be at most 200 characters.';
  if (!value.message) errors.message = 'Message is required.';
  else if (value.message.length > 2000) errors.message = 'Message must be at most 2000 characters.';
  return Object.keys(errors).length ? { errors } : { value };
}
