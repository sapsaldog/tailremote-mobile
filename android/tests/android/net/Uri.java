package android.net;

/**
 * Минимальный JVM-шим android.net.Uri для запуска UrlNormalizeTest без Android.
 * Реализует только то, что использует MainActivity.normalizeUrl: parse/getScheme/getHost/getPort.
 * В APK не попадает — компилируется отдельно в test-classes и идёт в classpath раньше android.jar.
 */
public class Uri {

    private final String scheme;
    private final String host;
    private final int port;

    private Uri(String scheme, String host, int port) {
        this.scheme = scheme;
        this.host = host;
        this.port = port;
    }

    public static Uri parse(String s) {
        if (s == null) throw new NullPointerException();
        int idx = s.indexOf("://");
        if (idx <= 0) return new Uri(null, null, -1);
        String scheme = s.substring(0, idx);
        String rest = s.substring(idx + 3);
        int end = rest.length();
        for (int i = 0; i < rest.length(); i++) {
            char c = rest.charAt(i);
            if (c == '/' || c == '?' || c == '#') {
                end = i;
                break;
            }
        }
        String authority = rest.substring(0, end);
        // IPv6 в скобках: [::1]:7443
        if (authority.startsWith("[")) {
            int close = authority.indexOf(']');
            if (close >= 0) {
                String host = authority.substring(1, close);
                int port = -1;
                String after = authority.substring(close + 1);
                if (after.startsWith(":")) {
                    try {
                        port = Integer.parseInt(after.substring(1));
                    } catch (NumberFormatException e) {
                        port = -1;
                    }
                }
                return new Uri(scheme, host, port);
            }
        }
        int colon = authority.lastIndexOf(':');
        if (colon > 0) {
            String hostPart = authority.substring(0, colon);
            int port = -1;
            try {
                port = Integer.parseInt(authority.substring(colon + 1));
            } catch (NumberFormatException e) {
                port = -1;
            }
            return new Uri(scheme, hostPart, port);
        }
        return new Uri(scheme, authority, -1);
    }

    public String getScheme() {
        return scheme;
    }

    public String getHost() {
        return host;
    }

    public int getPort() {
        return port;
    }

    @Override
    public String toString() {
        return scheme == null ? "" : scheme + "://" + host + (port == -1 ? "" : ":" + port);
    }
}