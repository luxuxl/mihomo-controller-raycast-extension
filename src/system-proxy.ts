import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);
const NETWORKSETUP = "/usr/sbin/networksetup";
const COMMAND_TIMEOUT_MS = 10000;

async function activeNetworkService(): Promise<string> {
  const { stdout: routeOut } = await execFileAsync("/sbin/route", ["-n", "get", "default"], {
    timeout: COMMAND_TIMEOUT_MS,
  });
  const device = routeOut.match(/interface:\s*(\S+)/)?.[1];
  if (!device) throw new Error("Could not determine the active network interface");

  const { stdout: orderOut } = await execFileAsync(NETWORKSETUP, ["-listnetworkserviceorder"], {
    timeout: COMMAND_TIMEOUT_MS,
  });
  const blocks = orderOut.split(/\n(?=\(\d+\)\s)/);
  for (const block of blocks) {
    const service = block.match(/^\(\d+\)\s+(.+)/)?.[1]?.trim();
    const iface = block.match(/Device:\s*([^)]+)\)/)?.[1]?.trim();
    if (service && iface === device) return service;
  }
  throw new Error(`No network service found for device ${device}`);
}

async function run(...args: string[]): Promise<void> {
  await execFileAsync(NETWORKSETUP, args, { timeout: COMMAND_TIMEOUT_MS });
}

export async function setSystemProxy({
  enabled,
  host,
  port,
}: {
  enabled: boolean;
  host: string;
  port: number;
}): Promise<string> {
  const service = await activeNetworkService();
  if (enabled) {
    await run("-setwebproxy", service, host, String(port));
    await run("-setsecurewebproxy", service, host, String(port));
    await run("-setsocksfirewallproxy", service, host, String(port));
    await run("-setwebproxystate", service, "on");
    await run("-setsecurewebproxystate", service, "on");
    await run("-setsocksfirewallproxystate", service, "on");
  } else {
    await run("-setwebproxystate", service, "off");
    await run("-setsecurewebproxystate", service, "off");
    await run("-setsocksfirewallproxystate", service, "off");
  }
  return service;
}
