import { types } from 'pg';

/**
 * Keep `date` columns as ISO `YYYY-MM-DD` strings. The default pg parser turns
 * them into local-midnight `Date` objects, which serialise to the previous day
 * in positive timezones and make the API inconsistent with the journal.
 */
types.setTypeParser(1082, (value: string) => value);
