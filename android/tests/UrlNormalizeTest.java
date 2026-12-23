package com.tailremote.app;

/**
 * Тест нормализации введённого адреса. Запускается на JVM без JUnit и Android:
 *   javac -cp classes;android.jar -d test-classes UrlNormalizeTest.java android/net/Uri.java
 *   java  -cp test-classes;classes;android.jar com.tailremote.app.UrlNormalizeTest
 * android.net.Uri подменяется JVM-шимом из android/tests/android/net/Uri.java
 * (classes-каталог идёт после test-classes, поэтому берётся шим).
 */
public class UrlNormalizeTest {

    private static int failures = 0;

    private static void check(boolean cond, String name) {
        if (cond) {
            System.out.println("  ok: " + name);
        } else {
            failures++;
            System.out.println("  FAIL: " + name);
        }
    }

    private static void eq(String actual, String expected, String name) {
        check(expected == null ? actual == null : expected.equals(actual),
                name + " (ожидалось «" + expected + "», получено «" + actual + "»)");
    }

    public static void main(String[] args) {
        System.out.println("UrlNormalizeTest");

        // stripWhitespace: пробелы, табы и переводы строк удаляются
        eq(MainActivity.stripWhitespace("a b\tc\nd\re\u000B"), "abcde", "stripWhitespace убирает пробелы/табы/переводы");
        eq(MainActivity.stripWhitespace(null), null, "stripWhitespace(null) == null");
        eq(MainActivity.stripWhitespace(""), "", "stripWhitespace('') == ''");
        eq(MainActivity.stripWhitespace("   "), "", "stripWhitespace из одних пробелов == ''");

        // регрессия бага «s+»: буквы s должны сохраняться (replaceAll("s+","") их бы вырезал)
        eq(MainActivity.stripWhitespace("ss"), "ss", "stripWhitespace сохраняет буквы s");
        eq(MainActivity.normalizeUrl("https://ss.example.ts.net:7443"),
                "https://ss.example.ts.net:7443", "normalizeUrl не вырезает буквы s из хоста");

        // нормальный адрес не меняется
        eq(MainActivity.normalizeUrl("https://pc.ts.net:7443"),
                "https://pc.ts.net:7443", "normalizeUrl('https://pc.ts.net:7443') без изменений");
        eq(MainActivity.normalizeUrl("http://192.168.0.113:7444/?token=abc"),
                "http://192.168.0.113:7444/?token=abc", "normalizeUrl с токеном и query без изменений");

        // пробелы/табы внутри адреса удаляются
        eq(MainActivity.normalizeUrl(" https:// machine . ts . net : 7443 "),
                "https://machine.ts.net:7443", "normalizeUrl убирает пробелы вокруг и внутри адреса");
        eq(MainActivity.normalizeUrl("https://mac\thine.ts.net:7443"),
                "https://machine.ts.net:7443", "normalizeUrl убирает таб внутри хоста");

        // без схемы добавляется https://
        eq(MainActivity.normalizeUrl("pc.ts.net:7443"),
                "https://pc.ts.net:7443", "normalizeUrl добавляет https:// без схемы");
        eq(MainActivity.normalizeUrl("192.0.2.5:7444"),
                "http://192.0.2.5:7444", "a host in the local network (port 7444) has http, not https");
        eq(MainActivity.normalizeUrl("192.0.2.5:7444/?token=abc"),
                "http://192.0.2.5:7444/?token=abc", "... also with a token");
        eq(MainActivity.normalizeUrl("https://192.0.2.5:7444"),
                "https://192.0.2.5:7444", "... but a typed scheme stays");
        eq(MainActivity.normalizeUrl("[fd7a:115c:a1e0::1]:7443"),
                "https://[fd7a:115c:a1e0::1]:7443", "IPv6 address without a scheme");

        // the QR code of a host is in capital letters
        eq(MainActivity.normalizeUrl("HTTP://192.0.2.5:7444/T/AbC"),
                "http://192.0.2.5:7444/T/AbC", "scheme in capital letters");
        eq(MainActivity.normalizeUrl("Https://pc.ts.net:7443"),
                "https://pc.ts.net:7443", "scheme in mixed letters");
        eq(MainActivity.normalizeUrl("FTP://pc.ts.net"), null, "another scheme in capital letters == null");

        // невалидные значения
        eq(MainActivity.normalizeUrl(null), null, "normalizeUrl(null) == null");
        eq(MainActivity.normalizeUrl(""), null, "normalizeUrl('') == null");
        eq(MainActivity.normalizeUrl("   "), null, "normalizeUrl из пробелов == null");
        eq(MainActivity.normalizeUrl("ftp://pc.ts.net"), null, "normalizeUrl с чужой схемой == null");
        eq(MainActivity.normalizeUrl("https://pc.ts.net"), "https://pc.ts.net", "normalizeUrl без порта без изменений");

        if (failures > 0) {
            System.out.println("FAILURES: " + failures);
            System.exit(1);
        }
        System.out.println("ALL OK");
    }
}