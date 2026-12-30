// Gli indirizzi da dare agli amici: solo quelli raggiungibili dalla rete di casa o dell'ufficio.
import { networkInterfaces } from 'node:os';
import { readFileSync } from 'node:fs';
import { LAN_PORT } from '../shared/net/lan.js';

const VIRTUAL = /^(lo|docker|br-|veth|virbr|vmnet|vboxnet|vnet|tun|tap|wg|zt|utun|awdl|llw|bridge|cni|flannel|cali|podman|lxc|lxd|incus|kube|nerdctl)|vEthernet|VirtualBox|VMware|Hyper-V|Loopback|WSL/i;
// La fascia 100.64/10 è anche di alcuni operatori: su una scheda di rete vera non basta a dire Tailscale.
const isTailscale = (name, ip) => { const [a, b] = ip.split('.').map(Number); return /tailscale/i.test(name) || (VIRTUAL.test(name) && a === 100 && b >= 64 && b < 128); };
const isPrivate = (ip) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);

/** → {lan:[ip], tailscale:[ip]}; prima gli indirizzi privati, che sono quelli della rete locale. */
export function findAddresses(ifaces = networkInterfaces()) {
  const lan = [], tailscale = [];
  for (const [name, list] of Object.entries(ifaces)) {
    for (const a of list || []) {
      if ((a.family !== 'IPv4' && a.family !== 4) || a.internal) continue;
      if (isTailscale(name, a.address)) tailscale.push(a.address);
      else if (!VIRTUAL.test(name) && !a.address.startsWith('169.254.')) lan.push(a.address);
    }
  }
  lan.sort((a, b) => isPrivate(b) - isPrivate(a));
  return { lan, tailscale };
}

/** La sottorete della prima rete locale, per esempio 192.168.1.0/24. */
export function lanSubnet(ifaces = networkInterfaces()) {
  const ip = findAddresses(ifaces).lan[0], a = Object.values(ifaces).flat().find((e) => e?.address === ip);
  if (!a?.netmask) return null;
  const mask = a.netmask.split('.').map(Number), bits = mask.reduce((n, m) => n + m.toString(2).replace(/0/g, '').length, 0);
  return `${ip.split('.').map((n, i) => n & mask[i]).join('.')}/${bits}`;
}

const read = (path) => { try { return readFileSync(path, 'utf8'); } catch { return ''; } };
/** Suggerimento per il firewall, aperto solo alla rete locale e senza privilegi: su Linux basta leggere la configurazione. */
export function firewallHint(port, platform = process.platform, readText = read, subnet = lanSubnet()) {
  if (platform === 'win32') return 'Se Windows chiede il permesso per Node.js, consenti le reti private.';
  if (platform === 'darwin') return 'Se il Mac chiede di accettare connessioni in entrata per node, consenti.';
  // Due porte: quella del gioco, e quella su cui i giochi si annunciano per comparire nell'elenco delle lobby.
  const ports = [[port, 'tcp'], [LAN_PORT, 'udp']], cmd = (one) => ports.map(([n, kind]) => `sudo ${one(n, kind)}`).join(' && ');
  if (/^\s*ENABLED\s*=\s*yes/im.test(readText('/etc/ufw/ufw.conf'))) return `Il firewall è attivo. Se gli altri non entrano o non vedono la tua lobby: ${cmd((n, kind) => `ufw allow ${subnet ? `from ${subnet} to any port ${n} proto ${kind}` : `${n}/${kind}`}`)}`;
  if (readText('/run/firewalld.pid') || readText('/var/run/firewalld.pid')) return `Il firewall è attivo. Se gli altri non entrano o non vedono la tua lobby: ${cmd((n, kind) => `firewall-cmd ${subnet ? `--add-rich-rule='rule family=ipv4 source address=${subnet} port port=${n} protocol=${kind} accept'` : `--add-port=${n}/${kind}`}`)}`;
  return `Se gli altri non entrano o non vedono la tua lobby, controlla che il firewall lasci passare le porte ${port} (TCP) e ${LAN_PORT} (UDP).`;
}
