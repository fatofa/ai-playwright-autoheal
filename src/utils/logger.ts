import winston from 'winston';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const logsDir = path.resolve(__dirname, '../../logs');

const logFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.errors({ stack: true }),
  winston.format.printf(({ timestamp, level, message, name, stack }) => {
    const prefix = name ? `[${name}] ` : '';
    const body = stack ? `${message}\n${stack}` : message;
    return `${timestamp} ${level.toUpperCase()} ${prefix}${body}`;
  })
);

const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, name }) => {
    const prefix = name ? `[${name}] ` : '';
    return `${timestamp} ${level} ${prefix}${message}`;
  })
);

/** Create a named child logger for a specific module */
export function createLogger(name: string): winston.Logger {
  return logger.child({ name });
}

/** Default application logger — writes to console + log files */
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: logFormat,
  transports: [
    new winston.transports.Console({ format: consoleFormat }),
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
    }),
    new winston.transports.File({
      filename: path.join(logsDir, 'app.log'),
    }),
  ],
});

export default logger;
