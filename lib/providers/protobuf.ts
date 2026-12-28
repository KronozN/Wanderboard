// Reads Protocol Buffers messages, the format of transport alerts. Only what those need: no groups or signed numbers.

type Value = number | Uint8Array;
export type Message = Map<number, Value[]>;

const VARINT = 0;
const FIXED_64 = 1;
const BYTES = 2;
const FIXED_32 = 5;

/** Splits a message into its numbered fields. Throws a SyntaxError when it is damaged. */
export function readMessage(bytes: Uint8Array): Message {
  const message: Message = new Map();
  let at = 0;

  function varint(): number {
    // Multiplies instead of shifting, because times don't fit in 32 bits forever.
    for (let value = 0, scale = 1; at < bytes.length; scale *= 128) {
      const byte = bytes[at++];
      value += (byte & 127) * scale;
      if (byte < 128) return value;
    }
    throw new SyntaxError("The message ends early");
  }
  function take(length: number): Uint8Array {
    if (at + length > bytes.length)
      throw new SyntaxError("The message ends early");
    at += length;
    return bytes.subarray(at - length, at);
  }
  function value(type: number): Value {
    if (type === VARINT) return varint();
    if (type === BYTES) return take(varint());
    if (type === FIXED_64) return take(8);
    if (type === FIXED_32) return take(4);
    throw new SyntaxError(`Unknown field type ${type}`);
  }

  while (at < bytes.length) {
    const tag = varint();
    const field = Math.floor(tag / 8);
    message.set(field, [...(message.get(field) ?? []), value(tag % 8)]);
  }
  return message;
}

export const numberIn = (message: Message, field: number) => {
  const value = message.get(field)?.at(-1);
  return typeof value === "number" ? value : undefined;
};

export const messagesIn = (message: Message, field: number): Message[] =>
  (message.get(field) ?? []).flatMap((value) =>
    typeof value === "number" ? [] : [readMessage(value)],
  );

const decoder = new TextDecoder();
export const textIn = (message: Message, field: number) => {
  const value = message.get(field)?.at(-1);
  return value instanceof Uint8Array ? decoder.decode(value) : undefined;
};
