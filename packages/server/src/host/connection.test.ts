import { expect, test } from "bun:test";
import type { NetworkInterfaceInfo } from "node:os";
import { connectionHost, localConnectionUrls, tailscaleConnection } from "./connection";

const ipv4 = (address: string, internal = false): NetworkInterfaceInfo => ({
	address,
	internal,
	family: "IPv4",
	netmask: "255.255.255.0",
	mac: "00:00:00:00:00:00",
	cidr: null,
});

test("listener policy enables IPv4 interfaces and disables back to loopback", () => {
	expect(connectionHost("localhost", true)).toBe("0.0.0.0");
	expect(connectionHost("127.0.0.1", false)).toBe("127.0.0.1");
	expect(connectionHost("0.0.0.0", false)).toBe("127.0.0.1");
});

test("LAN URLs use actual port, deduplicate and exclude loopback and unbound interfaces", () => {
	const interfaces = {
		loopback: [ipv4("127.0.0.1", true)],
		wifi: [ipv4("192.168.1.2")],
		duplicate: [ipv4("192.168.1.2")],
		ethernet: [ipv4("10.0.0.3")],
	};
	expect(localConnectionUrls(24243, "0.0.0.0", interfaces)).toEqual([
		"http://10.0.0.3:24243",
		"http://192.168.1.2:24243",
	]);
	expect(localConnectionUrls(24243, "localhost", interfaces)).toEqual([]);
	expect(localConnectionUrls(24243, "10.0.0.3", interfaces)).toEqual(["http://10.0.0.3:24243"]);
});

test("Tailscale reports only online Self IPv4 addresses and safe MagicDNS hostnames", () => {
	expect(
		tailscaleConnection(
			{
				BackendState: "Running",
				Self: {
					Online: true,
					TailscaleIPs: ["100.64.0.2", "fd7a:115c:a1e0::2", "invalid"],
					DNSName: "host.tail123.ts.net.",
				},
				Peer: { other: { DNSName: "other.ts.net" } },
			},
			24243,
		),
	).toEqual({
		state: "online",
		urls: ["http://100.64.0.2:24243", "http://host.tail123.ts.net:24243"],
	});
	expect(
		tailscaleConnection({ BackendState: "NeedsLogin", Self: { TailscaleIPs: ["100.64.0.2"] } }, 1),
	).toEqual({ state: "offline", urls: [] });
	expect(tailscaleConnection({ BackendState: "Running", Self: { Online: false } }, 1)).toEqual({
		state: "offline",
		urls: [],
	});
	expect(
		tailscaleConnection({ BackendState: "Running", Self: { DNSName: "host.ts.net/path" } }, 1).urls,
	).toEqual([]);
	expect(tailscaleConnection(null, 1)).toEqual({ state: "error", urls: [] });
});
