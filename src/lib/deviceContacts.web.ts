export type ContactRead =
  | { ok: true; contacts: { name: string; phones: string[] }[] }
  | { ok: false; reason: string };

type PickedContact = { name?: string[]; tel?: string[] };

export async function readDeviceContacts(): Promise<ContactRead> {
  const picker = (navigator as Navigator & { contacts?: { select: (props: string[], options: { multiple: boolean }) => Promise<PickedContact[]> } }).contacts;
  if (!picker?.select) {
    return { ok: false, reason: 'This browser cannot open your contacts. On your phone, ChefBuddy asks for contacts permission. You can still search by name or @username.' };
  }
  try {
    const picked = await picker.select(['name', 'tel'], { multiple: true });
    const contacts = (picked || []).slice(0, 200).map((item) => ({
      name: (item.name || []).join(' ').trim(),
      phones: item.tel || [],
    })).filter((item) => item.name || item.phones.length);
    return { ok: true, contacts };
  } catch (error) {
    const name = error instanceof DOMException ? error.name : '';
    if (name === 'AbortError') return { ok: false, reason: '' };
    return { ok: false, reason: 'Contacts permission was not allowed. Search by name or @username.' };
  }
}
