import { ApiError } from '../utils/ApiError.js';

export const validate = (schema, source = 'body') => {
  return (req, res, next) => {
    try {
      const dataToValidate = req[source];
      const validated = schema.parse(dataToValidate);
      req[source] = validated;
      next();
    } catch (error) {
      if (error && error.issues) {
        const details = error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message
        }));
        return next(
          ApiError.badRequest('VALIDATION_ERROR', 'Invalid request data', details)
        );
      }
      return next(ApiError.badRequest('VALIDATION_ERROR', 'Validation failed'));
    }
  };
};