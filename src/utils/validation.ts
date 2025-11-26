import Joi from 'joi';
import { PracticeArea, UrgencyLevel, SeniorityLevel, AvailabilityStatus } from '../types';

// Common validation schemas
export const uuidSchema = Joi.string().uuid().required();
export const emailSchema = Joi.string().email().required();
export const phoneSchema = Joi.string().pattern(/^\+?[\d\s\-\(\)]+$/).required();

export const practiceAreaSchema = Joi.string().valid(...Object.values(PracticeArea)).required();
export const urgencyLevelSchema = Joi.string().valid(...Object.values(UrgencyLevel)).required();
export const seniorityLevelSchema = Joi.string().valid(...Object.values(SeniorityLevel)).required();
export const availabilityStatusSchema = Joi.string().valid(...Object.values(AvailabilityStatus)).required();

// Utility functions
export const validateUUID = (value: string): boolean => {
  const { error } = uuidSchema.validate(value);
  return !error;
};

export const validateEmail = (value: string): boolean => {
  const { error } = emailSchema.validate(value);
  return !error;
};

export const validatePhone = (value: string): boolean => {
  const { error } = phoneSchema.validate(value);
  return !error;
};

export const normalizePhone = (phone: string): string => {
  return phone.replace(/\D/g, '');
};

export const sanitizeInput = (input: string): string => {
  return input.trim().replace(/[<>]/g, '');
};

export const isValidJson = (str: string): boolean => {
  try {
    JSON.parse(str);
    return true;
  } catch {
    return false;
  }
};