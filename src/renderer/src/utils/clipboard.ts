export async function copyText(value: string): Promise<void> {
  await window.multichat.copyText(value)
}
