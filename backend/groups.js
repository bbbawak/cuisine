import { readJsonStore, writeJsonStore } from './durable-store.js';
import fs from 'fs';
import path from 'path';

function problem(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function aboutCooking(text) {
  const value = String(text || '').trim();
  if (!value) return true;
  const lower = value.toLowerCase();
  if (/https?:|www\.|@|\bwhatsapp\b|\btelegram\b|\bvenmo\b|\bpaypal\b|\bcash ?app\b|\bmy address\b|\bphone number\b/.test(lower)) return false;
  if (/\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/.test(value)) return false;
  if (/\b[\w.+-]+@[\w.-]+\.\w{2,}\b/.test(value)) return false;
  return true;
}

function readFile(file) {
  try {
    const parsed = readJsonStore(file);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function present(group, personId) {
  const you = (group.members || []).find((item) => item.personId === personId);
  const accepted = (group.members || []).filter((item) => item.status === 'accepted');
  const owner = group.ownerId === personId;
  return {
    id: group.id,
    name: group.name,
    about: group.about || '',
    isPrivate: group.isPrivate === true,
    memberCount: accepted.length,
    you: owner ? 'owner' : you?.status === 'accepted' ? 'member' : you?.status === 'pending' ? 'pending' : 'none',
    requests: owner
      ? group.members.filter((item) => item.status === 'pending').map((item) => ({ personId: item.personId, name: item.name, username: item.username }))
      : [],
  };
}

export function createGroups({ file } = {}) {
  const groups = file ? readFile(file) : [];

  function save() {
    if (file && writeJsonStore(file, groups)) return;
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(groups, null, 2));
  }

  function must(id) {
    const group = groups.find((item) => item.id === id && !item.removed);
    if (!group) throw problem(404, 'That group is not on this server.');
    return group;
  }

  function accepted(group, personId) {
    return (group.members || []).some((item) => item.personId === personId && item.status === 'accepted');
  }

  function reload() {
    if (!file) return;
    try {
      const next = readFile(file);
      groups.splice(0, groups.length, ...(Array.isArray(next) ? next : []));
    } catch { /* Keep the groups already loaded when the store cannot be read. */ }
  }

  return {
    reload,
    groups,
    list(personId, query = '') {
      const id = String(personId || '');
      const needle = String(query || '').trim().toLowerCase();
      return groups
        .filter((group) => !group.removed)
        .filter((group) => !needle || `${group.name} ${group.about || ''}`.toLowerCase().includes(needle))
        .filter((group) => needle || group.isPrivate !== true || accepted(group, id) || group.ownerId === id)
        .map((group) => present(group, id))
        .sort((a, b) => a.name.localeCompare(b.name));
    },
    create(owner, input) {
      if (!owner?.id || !owner.username) throw problem(403, 'Create an account from Profile before starting a group.');
      const name = String(input?.name || '').trim().replace(/\s+/g, ' ').slice(0, 40);
      const about = String(input?.about || '').trim().slice(0, 280);
      if (name.length < 2) throw problem(400, 'Name the group.');
      if (!aboutCooking(name) || !aboutCooking(about)) throw problem(400, 'Keep the group about cooking. No links, phone numbers, or addresses.');
      const group = {
        id: `group-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name,
        about,
        isPrivate: input?.isPrivate === true,
        ownerId: owner.id,
        createdAt: new Date().toISOString(),
        members: [{ personId: owner.id, name: String(owner.name || 'Cook').slice(0, 40), username: owner.username, status: 'accepted', role: 'owner' }],
      };
      groups.unshift(group);

      save();
      return present(group, owner.id);
    },
    join(id, person) {
      if (!person?.id || !person.username) throw problem(403, 'Create an account from Profile before joining a group.');
      const group = must(id);
      const status = group.isPrivate && group.ownerId !== person.id ? 'pending' : 'accepted';
      const existing = group.members.find((item) => item.personId === person.id);
      if (existing?.status === 'accepted') return { group: present(group, person.id), status: 'accepted' };
      if (existing) {
        existing.status = status;
        existing.name = String(person.name || existing.name).slice(0, 40);
        existing.username = person.username;
      } else {
        group.members.push({ personId: person.id, name: String(person.name || 'Cook').slice(0, 40), username: person.username, status, role: 'member' });
      }
      save();
      return { group: present(group, person.id), status };
    },
    review(id, ownerId, personId, accept) {
      const group = must(id);
      if (group.ownerId !== String(ownerId)) throw problem(403, 'Only the person who started the group can accept members.');
      const row = group.members.find((item) => item.personId === String(personId) && item.status === 'pending');
      if (!row) throw problem(404, 'That request is not waiting.');
      row.status = accept ? 'accepted' : 'declined';
      save();
      return present(group, String(ownerId));
    },
    leave(id, personId) {
      const group = must(id);
      if (group.ownerId === String(personId)) throw problem(400, 'The person who started the group stays in it.');
      group.members = group.members.filter((item) => item.personId !== String(personId));
      save();
      return present(group, String(personId));
    },
    members(id, viewerId, query = '') {
      const group = must(id);
      const viewer = String(viewerId || '');
      const inside = accepted(group, viewer) || group.ownerId === viewer;
      if (group.isPrivate && !inside) throw problem(403, 'Join this group before searching the people in it.');
      if (!inside && group.isPrivate !== true && !viewer) throw problem(403, 'Create an account from Profile before searching a group.');
      const needle = String(query || '').trim().toLowerCase().replace(/^@/, '');
      return group.members
        .filter((item) => item.status === 'accepted')
        .filter((item) => !needle || item.username.toLowerCase().includes(needle) || item.name.toLowerCase().includes(needle))
        .map((item) => ({ personId: item.personId, name: item.name, username: item.username, role: item.role || 'member' }));
    },
  };
}
