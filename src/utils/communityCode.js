export function parseCommunityCode(value) {
  const match = /^([A-Z0-9]{1,3})\s*-?\s*([0-9]{4})$/i.exec(value.trim());
  return match && { prefix: match[1].toUpperCase(), digits: match[2] };
}
