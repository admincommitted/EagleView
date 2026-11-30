import { DataTypes } from 'sequelize';

// A JSON value kept as text (NVARCHAR(MAX)). MS SQL has no JSON column type in Sequelize, and SQLite stored
// DataTypes.JSON as text too, so the stored data stays the same: read back as the parsed object, written as JSON text.
export function jsonColumn(field, extra = {}) {
  return {
    type: DataTypes.TEXT,
    ...extra,
    get() {
      const text = this.getDataValue(field);
      if (text === null || text === undefined || text === '') return text ?? null;
      if (typeof text !== 'string') return text;
      try {
        return JSON.parse(text);
      } catch {
        return text;
      }
    },
    set(value) {
      this.setDataValue(field, value === null || value === undefined ? null : JSON.stringify(value));
    },
  };
}
