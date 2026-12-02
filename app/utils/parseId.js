const MAX_INT4 = 2147483647;

function parseId(value) {
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    return null;
  }

  const number = Number(value);

  if (!Number.isSafeInteger(number) || number > MAX_INT4) {
    return null;
  }

  return number;
}

module.exports = parseId;