import { networkInterfaces } from "node:os";
import ipaddr from "ipaddr.js";

export function publicAddress(ip: string) {
  const address = ipaddr.parse(ip);
  // IPv4 only. Reject special-use ranges, local interfaces and cloud platform addresses.
  return (
    address.kind() === "ipv4" &&
    address.range() === "unicast" &&
    ip !== "168.63.129.16" &&
    !Object.values(networkInterfaces()).some((rows) => rows?.some((row) => row.address === ip))
  );
}
