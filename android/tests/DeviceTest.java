package com.tailremote.app;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;

/**
 * Rules of the "My Devices" list. Runs on a plain JVM without JUnit and Android, like UrlNormalizeTest:
 *   java -cp test-classes:classes:android.jar com.tailremote.app.DeviceTest
 */
public class DeviceTest {

    private static final long NOW = 1_800_000_000_000L;
    private static final long HOUR = 60L * 60 * 1000;
    private static final long DAY = 24 * HOUR;
    private static final List<Device> NONE = Collections.emptyList();

    private static int failures = 0;

    private static void eq(Object actual, Object expected, String name) {
        boolean ok = expected == null ? actual == null : expected.equals(actual);
        if (!ok) failures++;
        System.out.println((ok ? "  ok: " : "  FAIL: ") + name
                + (ok ? "" : " (expected <" + expected + ">, got <" + actual + ">)"));
    }

    private static String url(String name) {
        return "https://" + name + ".example.ts.net:7443";
    }

    private static Device device(String name, Device.Status status, int ms, long seen) {
        return new Device(url(name), name, status, ms, seen);
    }

    private static Device online(String name) {
        return device(name, Device.Status.ONLINE, Device.NO_LATENCY, 0);
    }

    private static Device offline(String name, long seen) {
        return device(name, Device.Status.OFFLINE, Device.NO_LATENCY, seen);
    }

    /** "name status latency" of every row, in order. */
    private static String show(List<Device> list) {
        StringBuilder sb = new StringBuilder();
        for (Device d : list) {
            if (sb.length() > 0) sb.append(", ");
            sb.append(d.name).append(' ').append(d.status).append(' ').append(d.latencyMs);
        }
        return sb.toString();
    }

    public static void main(String[] args) {
        System.out.println("DeviceTest");

        // addresses
        eq(Device.baseUrl(" https://PC.Example.ts.net:7443/?token=abc#x "), "https://pc.example.ts.net:7443", "baseUrl keeps scheme, host and port only");
        eq(Device.baseUrl("https://pc.example.ts.net.:443/"), "https://pc.example.ts.net", "baseUrl drops the final dot and the default port");
        eq(Device.baseUrl("http://pc.example.ts.net:7443"), null, "baseUrl refuses http");
        eq(Device.baseUrl("https://100.64.0.7:7443"), null, "baseUrl refuses an IPv4 address");
        eq(Device.baseUrl("https://[fd7a:115c:a1e0::1]:7443"), null, "baseUrl refuses an IPv6 address");
        eq(Device.baseUrl("https://pc:7443"), null, "baseUrl refuses a name without a domain");
        eq(Device.baseUrl("https://user@pc.example.ts.net"), null, "baseUrl refuses user info");
        eq(Device.baseUrl("javascript:alert(1)"), null, "baseUrl refuses other schemes");
        eq(Device.baseUrl("not an address"), null, "baseUrl refuses text");
        eq(Device.baseUrl(null), null, "baseUrl(null) == null");

        eq(Device.peerUrl(url("a"), url("b")), url("b"), "peerUrl accepts the same tailnet");
        eq(Device.peerUrl(url("a"), "https://shared.other.ts.net:7443"), "https://shared.other.ts.net:7443", "peerUrl accepts a computer shared from another tailnet");
        eq(Device.peerUrl(url("a"), "https://evil.example.com:7443"), null, "peerUrl refuses a public host");
        eq(Device.peerUrl(url("a"), "http://b.example.ts.net:7443"), null, "peerUrl refuses http");
        eq(Device.peerUrl("https://a.vpn.example.org", "https://b.vpn.example.org"), "https://b.vpn.example.org", "peerUrl accepts the same own domain");
        eq(Device.peerUrl("https://a.vpn.example.org", "https://b.example.org"), null, "peerUrl refuses another domain");

        eq(Device.isTailscaleAddress(new byte[]{100, 64, 0, 1}), true, "100.64.0.1 is a Tailscale address");
        eq(Device.isTailscaleAddress(new byte[]{100, 127, (byte) 255, (byte) 254}), true, "100.127.255.254 is a Tailscale address");
        eq(Device.isTailscaleAddress(new byte[]{100, (byte) 128, 0, 1}), false, "100.128.0.1 is not");
        eq(Device.isTailscaleAddress(new byte[]{100, 63, 0, 1}), false, "100.63.0.1 is not");
        eq(Device.isTailscaleAddress(new byte[]{(byte) 192, (byte) 168, 0, 1}), false, "192.168.0.1 is not");
        byte[] v6 = new byte[16];
        byte[] prefix = {(byte) 0xFD, 0x7A, 0x11, 0x5C, (byte) 0xA1, (byte) 0xE0};
        System.arraycopy(prefix, 0, v6, 0, prefix.length);
        eq(Device.isTailscaleAddress(v6), true, "fd7a:115c:a1e0:: is a Tailscale address");
        eq(Device.isTailscaleAddress(new byte[16]), false, "another IPv6 address is not");

        // time
        eq(Device.parseTime("2027-01-15T08:00:00Z"), NOW, "parseTime UTC");
        eq(Device.parseTime("2027-01-15T01:00:00.123456789-07:00"), NOW + 123, "parseTime with offset and nanoseconds");
        eq(Device.parseTime("0001-01-01T00:00:00Z"), 0L, "parseTime: the 'never' value is unknown");
        eq(Device.parseTime(""), 0L, "parseTime('') is unknown");
        eq(Device.parseTime("yesterday"), 0L, "parseTime of text is unknown");

        // names
        eq(new Device(url("pc-7"), "  ", Device.Status.ONLINE, 1, 0).name, "pc-7", "without a name the machine name is shown");

        // first search from one computer: it reports the others, and answers for itself
        eq(show(Device.merge(NONE, Arrays.asList(online("mac"), offline("old", NOW - DAY)),
                Arrays.asList(device("pc", Device.Status.ONLINE, 12, 0), device("mac", Device.Status.ONLINE, 9, 0)), NOW, true)),
                "mac ONLINE 9, pc ONLINE 12, old OFFLINE -1", "asked and reported computers are joined, switched-off ones last");

        eq(show(Device.merge(NONE, Arrays.asList(online("mac")), NONE, NOW, true)),
                "mac ONLINE -1", "online for another computer but silent for this phone: still offered");
        eq(show(Device.merge(NONE, Arrays.asList(offline("mac", 0), online("mac")), NONE, NOW, true)),
                "mac ONLINE -1", "two reports disagree: online wins (1)");
        eq(show(Device.merge(NONE, Arrays.asList(online("mac"), offline("mac", 0)), NONE, NOW, true)),
                "mac ONLINE -1", "two reports disagree: online wins (2)");
        eq(show(Device.merge(NONE, Arrays.asList(offline("mac", 0)), Arrays.asList(device("mac", Device.Status.ONLINE, 5, 0)), NOW, true)),
                "mac ONLINE 5", "an answer to this phone beats a report");

        Device renamed = new Device(url("mac"), "Studio", Device.Status.ONLINE, Device.NO_LATENCY, 0);
        Device self = new Device(url("mac"), "Someone's Mac", Device.Status.ONLINE, 5, 0);
        eq(Device.merge(NONE, Arrays.asList(renamed), Arrays.asList(self), NOW, true).get(0).name, "Studio", "the name of the report is kept");
        eq(Device.merge(NONE, NONE, Arrays.asList(self), NOW, true).get(0).name, "Someone's Mac", "without a report the own name is shown");
        eq(Device.merge(Arrays.asList(renamed), NONE, Arrays.asList(self), NOW, false).get(0).name, "Studio", "while the reports are missing, the name of the last search stays");
        eq(Device.merge(Arrays.asList(renamed), NONE, Arrays.asList(self), NOW, true).get(0).name, "Someone's Mac", "... but not longer");

        // later searches
        List<Device> known = Arrays.asList(device("a", Device.Status.CHECKING, -1, NOW - HOUR), device("b", Device.Status.CHECKING, -1, NOW - HOUR));
        eq(show(Device.merge(known, NONE, Arrays.asList(device("b", Device.Status.ONLINE, 7, 0)), NOW, false)),
                "a CHECKING -1, b ONLINE 7", "while searching, the others keep their status and place");
        eq(show(Device.merge(known, NONE, Arrays.asList(device("b", Device.Status.ONLINE, 7, 0)), NOW, true)),
                "b ONLINE 7, a OFFLINE -1", "after the search, a silent computer is offline");
        List<Device> gone = Device.merge(known, NONE, NONE, NOW, true);
        eq(show(gone), "a OFFLINE -1, b OFFLINE -1", "nobody answers: the known computers stay, offline");
        eq(gone.get(0).lastSeen, NOW - HOUR, "... with the time they were last online");

        eq(show(Device.merge(Arrays.asList(offline("a", NOW - 31 * DAY), offline("b", NOW - 29 * DAY)), NONE, NONE, NOW, true)),
                "b OFFLINE -1", "forgotten after 30 days");
        eq(Device.merge(Arrays.asList(offline("a", NOW - HOUR)), Arrays.asList(offline("a", 0)), NONE, NOW, true).get(0).lastSeen,
                NOW - HOUR, "a report without a time keeps the known one");
        eq(Device.merge(NONE, Arrays.asList(offline("a", NOW - DAY)), NONE, NOW, true).get(0).lastSeen,
                NOW - DAY, "a report brings the time");
        eq(show(Device.merge(NONE, Arrays.asList(online("b"), online("A"), online("c")), NONE, NOW, true)),
                "A ONLINE -1, b ONLINE -1, c ONLINE -1", "sorted by name, ignoring case");

        if (failures > 0) {
            System.out.println("FAILED: " + failures);
            System.exit(1);
        }
        System.out.println("all passed");
    }
}
