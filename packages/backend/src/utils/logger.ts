// FILE: packages/backend/src/utils/logger.ts
/**
 * Structured Logging Service
 *
 * Provides consistent, structured logging throughout the application.
 * Uses Pino for high-performance JSON logging.
 *
 * Usage:
 *   import logger from '../utils/logger';
 *   logger.info('User logged in', { userId: '123', email: 'user@example.com' });
 *   logger.error('Database connection failed', { error: err.message });
 */

import pino from 'pino';

// Determine log level from environment
const level = process.env.LOG_LEVEL || (process.env.NODE_ENV === 'production' ? 'info' : 'debug');

// Create logger instance
const logger = pino({
  level,
  // Use pretty printing in development
  transport: process.env.NODE_ENV !== 'production' ? {
    target: 'pino-pretty',
    options: {
      colorize: true,
      translateTime: 'SYS:standard',
      ignore: 'pid,hostname',
    },
  } : undefined,
  // Base properties included in every log
  base: {
    service: 'financeos-backend',
    version: process.env.npm_package_version || '1.0.0',
  },
  // Custom timestamp format
  timestamp: pino.stdTimeFunctions.isoTime,
  // Format error objects properly
  formatters: {
    level: (label) => ({ level: label }),
  },
});

// Export typed logger with helper methods
export default logger;

// Export child logger factory for module-specific logging
export const createModuleLogger = (module: string) => {
  return logger.child({ module });
};

// Common log patterns
export const loggers = {
  // Route-level logging
  route: createModuleLogger('routes'),

  // Service-level logging
  service: createModuleLogger('services'),

  // Database operations
  database: createModuleLogger('database'),

  // Authentication
  auth: createModuleLogger('auth'),

  // Payroll operations
  payroll: createModuleLogger('payroll'),

  // GL operations
  gl: createModuleLogger('gl'),

  // API requests
  api: createModuleLogger('api'),

  // Consolidation operations
  consolidation: createModuleLogger('consolidation'),
};

// Request logging middleware
export const requestLogger = (req: any, res: any, next: any) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const logData = {
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      duration: `${duration}ms`,
      userAgent: req.headers['user-agent'],
      ip: req.ip || req.connection?.remoteAddress,
    };

    if (res.statusCode >= 500) {
      loggers.api.error(logData, 'Request failed');
    } else if (res.statusCode >= 400) {
      loggers.api.warn(logData, 'Request client error');
    } else {
      loggers.api.info(logData, 'Request completed');
    }
  });

  next();
};

// Error logging helper
export const logError = (error: Error, context?: Record<string, any>) => {
  logger.error({
    error: {
      name: error.name,
      message: error.message,
      stack: error.stack,
    },
    ...context,
  }, 'Error occurred');
};
