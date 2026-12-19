/// <reference types="@raycast/api">

/* 🚧 🚧 🚧
 * This file is auto-generated from the extension's manifest.
 * Do not modify manually. Instead, update the `package.json` file.
 * 🚧 🚧 🚧 */

/* eslint-disable @typescript-eslint/ban-types */

type ExtensionPreferences = {
  /** API Host - Mihomo external controller address. */
  "apiHost": string,
  /** API Secret - external-controller secret, leave empty if none is set. */
  "apiSecret"?: string,
  /** Sync System Proxy - Turn the system HTTP/HTTPS/SOCKS proxy on when switching to Rule or Global. Direct leaves it unchanged. */
  "syncSystemProxy": boolean
}

/** Preferences accessible in all the extension's commands */
declare type Preferences = ExtensionPreferences

declare namespace Preferences {
  /** Preferences accessible in the `proxy-groups` command */
  export type ProxyGroups = ExtensionPreferences & {}
  /** Preferences accessible in the `connections` command */
  export type Connections = ExtensionPreferences & {}
  /** Preferences accessible in the `rules` command */
  export type Rules = ExtensionPreferences & {}
  /** Preferences accessible in the `subscription` command */
  export type Subscription = ExtensionPreferences & {}
  /** Preferences accessible in the `mode` command */
  export type Mode = ExtensionPreferences & {}
  /** Preferences accessible in the `settings` command */
  export type Settings = ExtensionPreferences & {}
}

declare namespace Arguments {
  /** Arguments passed to the `proxy-groups` command */
  export type ProxyGroups = {}
  /** Arguments passed to the `connections` command */
  export type Connections = {}
  /** Arguments passed to the `rules` command */
  export type Rules = {}
  /** Arguments passed to the `subscription` command */
  export type Subscription = {}
  /** Arguments passed to the `mode` command */
  export type Mode = {}
  /** Arguments passed to the `settings` command */
  export type Settings = {}
}

