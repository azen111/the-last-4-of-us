// The address other devices on the same Wi-Fi can open. A computer often has
// extra network cards that exist only inside it (WSL, virtual machines); no phone can reach those.
const INSIDE = /vethernet|wsl|hyper-v|virtualbox|vmware|vmnet|docker|bluetooth|^br-|^veth|^virbr/i;
/** @param {ReturnType<import('node:os').networkInterfaces>} cards @returns {string[]} real addresses, Wi-Fi first */
export function lanAddresses(cards) {
  const out = [];
  for (const [name, list] of Object.entries(cards)) for (const a of list) {
    if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.') && !INSIDE.test(name)) out.push([/wi-?fi|wlan|wlp/i.test(name) ? 0 : 1, a.address]);
  }
  return out.sort((x, y) => x[0] - y[0]).map((x) => x[1]);
}
