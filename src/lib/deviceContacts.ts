import * as Contacts from 'expo-contacts';

export type ContactRead =
  | { ok: true; contacts: { name: string; phones: string[] }[] }
  | { ok: false; reason: string };

export async function readDeviceContacts(): Promise<ContactRead> {
  const current = await Contacts.getPermissionsAsync();
  const next = current.status === 'granted' ? current : await Contacts.requestPermissionsAsync();
  if (next.status !== 'granted') {
    return { ok: false, reason: 'Contacts permission was not allowed. Search by name or @username.' };
  }
  const page = await Contacts.getContactsAsync({
    fields: [Contacts.Fields.PhoneNumbers, Contacts.Fields.Name],
    pageSize: 200,
    pageOffset: 0,
  });
  const contacts = (page.data || []).map((item) => ({
    name: item.name || '',
    phones: (item.phoneNumbers || []).map((phone) => phone.number || '').filter(Boolean),
  })).filter((item) => item.name || item.phones.length);
  return { ok: true, contacts };
}
