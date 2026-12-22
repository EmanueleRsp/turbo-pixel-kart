// Gli indirizzi da dare agli amici: solo quelli raggiungibili dalla rete di casa o dell'ufficio.
import { networkInterfaces } from 'node:os';
import { readFileSync } from 'node:fs';

const VIRTUAL = /^(lo|docker|br-|veth|virbr|vmnet|vboxnet|vnet|tun|tap|wg|zt|utun|awdl|llw|bridge|cni|flannel|cali|podman|lxc|lxd|incus|kube|nerdctl)|vEthernet|VirtualBox|VMware|Hyper-V|Loopback|WSL/i;
const isTailscale = (name, ip) => { const [a, b] = ip.split('.').map(Number); return /tailscale/i.test(name) || (a === 100 && b >= 64 && b < 128); };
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

const read = (path) => { try { return readFileSync(path, 'utf8'); } catch { return ''; } };
/** Suggerimento per il firewall, senza privilegi: su Linux basta leggere la configurazione. */
export function firewallHint(port, platform = process.platform, readText = read) {
  if (platform === 'win32') return 'Se Windows chiede il permesso per Node.js, consenti le reti private.';
  if (platform === 'darwin') return 'Se il Mac chiede di accettare connessioni in entrata per node, consenti.';
  if (/^\s*ENABLED\s*=\s*yes/im.test(readText('/etc/ufw/ufw.conf'))) return `Il firewall è attivo. Se gli altri non entrano: sudo ufw allow ${port}/tcp`;
  if (readText('/run/firewalld.pid') || readText('/var/run/firewalld.pid')) return `Il firewall è attivo. Se gli altri non entrano: sudo firewall-cmd --add-port=${port}/tcp`;
  return `Se gli altri non entrano, controlla che il firewall lasci passare la porta ${port}.`;
}
