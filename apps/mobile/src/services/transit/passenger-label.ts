import type { BackendLine } from '../api/backend-client';

export function cleanName(value?: string) {
  return typeof value === 'string' ? value.replace(/[\s_]+/g, ' ').trim() : '';
}

export function placeLabel(name?: string, city?: string) {
  const place = cleanName(name);
  const locality = cleanName(city);
  return !place || !locality || place.includes(locality) ? place : place + ', ' + locality;
}

// Older saved selections can predate the structured labels. Only strip
// variant codes inside MOT's paired endpoint format, never a plain stop name.
export function lineLabels(line: BackendLine) {
  const [start, end] = cleanName(line.longName).split('<->');
  const origin = placeLabel(line.originName, line.originCity) || (end ? start.trim() : '');
  const destination = placeLabel(line.destinationName || line.terminalName, line.destinationCity)
    || (end ? end.replace(/-\d+[א-תA-Za-z#]*$/, '').trim() : '');
  return {origin, destination, title: destination || start || line.shortName || line.id};
}
