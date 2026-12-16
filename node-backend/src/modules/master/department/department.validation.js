import { z } from 'zod';

const EMAIL_PATTERN = /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/;
const PHONE_PATTERN = /^[0-9+()\-\s,/]{6,120}$/;

const optionalText = (max) =>
  z
    .union([z.string(), z.null()])
    .optional()
    .transform((value) => {
      if (value === undefined) return undefined;
      const trimmed = String(value ?? '').trim();
      return trimmed ? trimmed.slice(0, max) : null;
    });

const cleanCode = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    const trimmed = String(value ?? '')
      .trim()
      .toUpperCase();
    return trimmed ? trimmed.slice(0, 30) : null;
  });

const cleanEmails = z
  .union([z.string(), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    const list = String(value ?? '')
      .split(/[,;]/)
      .map((item) => item.trim().toLowerCase())
      .filter(Boolean);
    return list.length ? list.join(', ') : null;
  })
  .refine(
    (value) => !value || value.split(', ').every((email) => EMAIL_PATTERN.test(email)),
    'Enter valid head email address(es), comma-separated',
  );

const cleanPhone = z
  .union([z.string(), z.number(), z.null()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    const list = String(value ?? '')
      .split(/[,;]/)
      .map((item) => item.trim())
      .filter(Boolean);
    return list.length ? list.join(', ') : null;
  })
  .refine((value) => {
    if (!value) return true;
    return PHONE_PATTERN.test(value) && value.split(', ').every((num) => {
      const digits = num.replace(/\D/g, '');
      return digits.length >= 10 && digits.length <= 15;
    });
  }, 'Head number must be 10 to 15 digits (comma-separated for multiple)');

const cleanBoolean = z
  .union([z.boolean(), z.number(), z.string()])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (typeof value === 'boolean') return value;
    if (value === 0 || value === '0' || String(value).toLowerCase() === 'false') return false;
    return true;
  });

export const departmentCreateSchema = z
  .object({
    code: cleanCode,
    name: z
      .string({ error: 'Department name is required' })
      .trim()
      .min(1, 'Department name is required')
      .max(120, 'Department name max 120 characters'),
    desc: optionalText(2000),
    description: optionalText(2000),
    head_name: optionalText(120),
    headName: optionalText(120),
    head_email: cleanEmails,
    headEmail: cleanEmails,
    head_number: cleanPhone,
    headNumber: cleanPhone,
    isactive: cleanBoolean,
    isActive: cleanBoolean,
  })
  .transform((data) => ({
    code: data.code ?? null,
    name: data.name,
    desc: data.desc !== undefined ? data.desc : (data.description ?? null),
    head_name: data.head_name !== undefined ? data.head_name : (data.headName ?? null),
    head_email: data.head_email !== undefined ? data.head_email : (data.headEmail ?? null),
    head_number: data.head_number !== undefined ? data.head_number : (data.headNumber ?? null),
    isactive: data.isactive !== undefined ? data.isactive : (data.isActive ?? true),
  }));

export const departmentUpdateSchema = z
  .object({
    code: cleanCode,
    name: z
      .string()
      .trim()
      .min(1, 'Department name cannot be empty')
      .max(120, 'Department name max 120 characters')
      .optional(),
    desc: optionalText(2000),
    description: optionalText(2000),
    head_name: optionalText(120),
    headName: optionalText(120),
    head_email: cleanEmails,
    headEmail: cleanEmails,
    head_number: cleanPhone,
    headNumber: cleanPhone,
    isactive: cleanBoolean,
    isActive: cleanBoolean,
  })
  .transform((data) => {
    const out = {};
    if (data.code !== undefined) out.code = data.code;
    if (data.name !== undefined) out.name = data.name;
    if (data.desc !== undefined || data.description !== undefined) {
      out.desc = data.desc !== undefined ? data.desc : data.description;
    }
    if (data.head_name !== undefined || data.headName !== undefined) {
      out.head_name = data.head_name !== undefined ? data.head_name : data.headName;
    }
    if (data.head_email !== undefined || data.headEmail !== undefined) {
      out.head_email = data.head_email !== undefined ? data.head_email : data.headEmail;
    }
    if (data.head_number !== undefined || data.headNumber !== undefined) {
      out.head_number = data.head_number !== undefined ? data.head_number : data.headNumber;
    }
    if (data.isactive !== undefined || data.isActive !== undefined) {
      out.isactive = data.isactive !== undefined ? data.isactive : data.isActive;
    }
    return out;
  });

export const departmentErrorBody = (message) => ({ success: false, error: message });
