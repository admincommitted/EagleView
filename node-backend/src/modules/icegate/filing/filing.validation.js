import { z } from 'zod';

/** The old routes answered a missing field with { success: false, error }. */
export const failureBody = (message) => ({ success: false, error: message });

const required = (message) => z.any().refine((value) => !!value, { message });

const jobDataRequired = required('jobData is required');
const exportDataRequired = required('exportData is required');
const pinRequired = required('Enter the DSC token PIN');

export const billOfEntrySchema = z.looseObject({ jobData: jobDataRequired });

export const signBillOfEntrySchema = z.looseObject({ jobData: jobDataRequired, pin: pinRequired });

export const shippingBillSchema = z.looseObject({ exportData: exportDataRequired });

// the PIN is for the server's signer; a file already signed on the operator's PC (signed) needs none
export const signShippingBillSchema = z
  .looseObject({ exportData: exportDataRequired })
  .refine((body) => !!body.pin || !!body.signed, { message: 'Enter the DSC token PIN', path: ['pin'] });

export const sbAmendmentSchema = z.looseObject({
  jobId: required('jobId is required'),
  amendReason: required('amendReason is required'),
});
