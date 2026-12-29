// What a door that only notes writes on what a command makes: in the person's own folder, and for a job on a copy that has not named Docker.
import { isRecord } from './asked.ts';
import { DEVELOPS, LABELS, type Labels } from './boxes.ts';
import type { Ground } from './granted.ts';

type Fields = Readonly<Record<string, unknown>>;
export const withLabels = (wants: Fields, labels: Labels): Fields => ({ ...wants, Labels: { ...isRecord(wants.Labels) && wants.Labels, ...labels } });

/**
 * A container, with the labels of its command. What it starts itself belongs to the command too, so it gets the door in place of the
 * socket. A development container in the folder of a person stays when the door is gone, so it keeps what it asks for. One that only its image calls so is none.
 */
export function notedBox(wants: Fields, labels: Labels, { sockets, door }: Pick<Ground, 'sockets' | 'door'>): Fields {
  const { Labels: said, HostConfig: host } = wants;
  const develops = isRecord(said) ? said[DEVELOPS] : undefined;
  const its = withLabels({ ...wants, Labels: { [DEVELOPS]: '', ...isRecord(said) && said } }, labels);
  if ((develops && !labels[LABELS.copy]) || !isRecord(host)) return its;
  const isSocket = (some: unknown) => sockets.some((one) => one === some);
  const bound = (one: unknown) => { const [source, ...more] = String(one).split(':'); return more.length && isSocket(source) ? [door, ...more].join(':') : one; };
  const mounted = (one: unknown) => isRecord(one) && one.Type === 'bind' && isSocket(one.Source) ? { ...one, Source: door } : one;
  return { ...its, HostConfig: { ...host, ...Array.isArray(host.Binds) && { Binds: host.Binds.map(bound) }, ...Array.isArray(host.Mounts) && { Mounts: host.Mounts.map(mounted) } } };
}
