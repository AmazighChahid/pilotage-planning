// Listes de valeurs et codes hierarchiques (TBkndOutlCode) : entrees des listes, valeur d'un renvoi, valeur d'un code hierarchique.
// Porte de MPXJ (CustomFieldValueReader, CustomFieldValueReader14, CustomFieldValueItem, CustomFieldContainer,
// VarDataFieldReader, MPP14Reader.getCustomFieldOutlineCodeValue), LGPL-2.1.
// Ajoute pour Master plan (2026-11-20, lot 12).
import { getShort, getInt, getDouble, getTimestamp, getUnicodeString } from './bytes.js';
import { readFixedMeta, readFixedData, readVarMeta12, VarData } from './blocks.js';
import { durationTimeUnits, adjustedDuration } from './units.js';

const OUTLINE_CODE_DIR = '   114/TBkndOutlCode';
const UNIQUE_ID_OFFSET = 4;
const VALUE_LIST_VALUE = 22;
const OUTLINECODE_DATA = 22;

// Types d'entree (CustomFieldValueDataType) : code -> nature de la valeur.
const TYPES = { 4: 'DATE', 6: 'DURATION', 9: 'COST', 15: 'NUMBER', 21: 'TEXT', 27: 'FINISH_DATE' };

// Cle d'un GUID : ses 16 octets en hexadecimal (meme egalite que MPPUtility.getGUID) ; null si trop court.
function guidKey(data, offset) {
  if (!data || data.length <= offset + 15) return null;
  return [...data.subarray(offset, offset + 16)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Valeur d'une entree selon son type (getTypedValue) ; un type inconnu est lu comme un texte.
function typedValue(type, value, calendar) {
  switch (type) {
    case 'DATE':
    case 'FINISH_DATE': return { kind: 'date', value: getTimestamp(value, 0) };
    case 'DURATION': return { kind: 'duration', value: adjustedDuration(calendar, getInt(value, 0), durationTimeUnits(getShort(value, 4), calendar.defaultDurationUnits)) };
    case 'COST': return { kind: 'number', value: getDouble(value, 0) / 100 };
    case 'NUMBER': return { kind: 'number', value: getDouble(value, 0) };
    default: return { kind: 'string', value: getUnicodeString(value, 0) };
  }
}

// Entrees des listes de valeurs et des codes hierarchiques : par N° unique et par GUID (la derniere lue l'emporte), plus la table des codes.
export function readValueLists(ctx) {
  const stream = name => ctx.stream(`${OUTLINE_CODE_DIR}/${name}`);
  const varData = new VarData(readVarMeta12(stream('VarMeta')), stream('Var2Data'));
  const fixedData = readFixedData(readFixedMeta(stream('FixedMeta'), 10), stream('FixedData'));
  const fixedData2 = readFixedData(readFixedMeta(stream('Fixed2Meta'), 10), stream('Fixed2Data'));
  // Positions dans les blocs fixes : elles changent apres Project 2010.
  const recent = (ctx.applicationVersion ?? 0) > 14;
  const typeOffset = recent ? 16 : 32;
  const parentOffset = recent ? 10 : 8;
  const byUniqueId = new Map();
  const byGuid = new Map();
  fixedData.items.forEach((data, index) => {
    if (!data) return;
    const uniqueId = getShort(data, UNIQUE_ID_OFFSET);
    if (!varData.hasUniqueID(uniqueId)) return;
    const value = varData.getByteArray(uniqueId, VALUE_LIST_VALUE);
    if (!value) return;
    const data2 = fixedData2.items[index] ?? null;
    const guid = guidKey(data2, 0);
    const item = { uniqueId, guid, parentUniqueId: getShort(data, parentOffset), ...typedValue(TYPES[data2 ? getShort(data2, typeOffset) : -1], value, ctx.calendar) };
    byUniqueId.set(uniqueId, item);
    if (guid !== null) byGuid.set(guid, item);
  });
  return { byUniqueId, byGuid, varData };
}

// Entree designee par un renvoi (2 octets de drapeau, N° unique, GUID) : par N° unique, a defaut par GUID (VarDataFieldReader.getValueByID).
export function lookupItem(lists, data) {
  const uniqueId = data.length >= 6 ? getInt(data, 2) : 0;
  const byGuid = () => lists.byGuid.get(guidKey(data, 6)) ?? null;
  if (uniqueId === -1) return byGuid();
  return lists.byUniqueId.get(uniqueId) ?? byGuid();
}

// Code hierarchique d'un element : entree de la table et ses parents joints par un point, ou texte libre de la table des codes.
export function outlineCodeValue(lists, varData, id, key) {
  const data = varData.getByteArray(id, key);
  const mask = data && data.length >= 2 ? getShort(data, 0) : 0;
  const uniqueId = data && data.length >= 6 ? getInt(data, 2) : 0;
  if ((mask & 0xff00) !== 0x0700) return lists.varData.getUnicodeString(uniqueId, OUTLINECODE_DATA);
  const item = lists.byUniqueId.get(uniqueId);
  if (!item) return null;
  const value = item.kind === 'string' ? item.value : null;
  const parent = parentCode(lists, item.parentUniqueId);
  return value !== null && parent ? `${parent}.${value}` : value;
}

// Code des parents d'une entree, vide a la racine (N° unique 0).
function parentCode(lists, uniqueId) {
  if (uniqueId === 0) return '';
  const item = lists.byUniqueId.get(uniqueId);
  if (!item) return null;
  const value = item.kind === 'string' ? item.value : null;
  if (value === null || uniqueId === item.parentUniqueId) return value;
  const parent = parentCode(lists, item.parentUniqueId);
  return parent ? `${parent}.${value}` : value;
}
