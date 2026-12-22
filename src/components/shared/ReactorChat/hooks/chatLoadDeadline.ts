/** A read must settle, or explicitly fail; silence is not an empty result. */
export const withChatDeadline = async <T,>(work: Promise<T>, timeoutMs = 30_000): Promise<T> => {
  let timer: ReturnType<typeof setTimeout>;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Loading the conversation timed out. Please retry.')), timeoutMs);
      }),
    ]);
  } finally {
    clearTimeout(timer!);
  }
};
