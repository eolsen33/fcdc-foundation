<?php
/* FCDC HOPE Foundation — visitor counter.

   js/main.js sends one small POST here per page view. Each view becomes one line in
   a monthly CSV kept OUTSIDE the web root (never served, never touched by a deploy):

       time (UTC), page, referring site, visitor tag, device

   Privacy, on purpose: no cookies, no IP address stored, nothing sent to a third
   party. The "visitor tag" is a hash of the IP + browser mixed with a random key
   that is thrown away and replaced every day, so the same person can be counted
   once per day but cannot be followed from one day to the next, and the tag
   cannot be turned back into an address.

   There is no public report page. The CSVs are read from the hosting account. */

declare(strict_types=1);

const SITE_HOSTS = ['fcdcfoundation.org', 'www.fcdcfoundation.org'];
const MAX_MONTH_BYTES = 20 * 1024 * 1024;   // stop writing if a month's file is ever flooded

header('Cache-Control: no-store');
header('X-Robots-Tag: noindex');

function done(): never { http_response_code(204); exit; }

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') { http_response_code(405); exit; }

// Same-site browsers only: the page's own script is the only legitimate caller.
$site = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? '';
if ($site !== '' && $site !== 'same-origin') done();
$origin = $_SERVER['HTTP_ORIGIN'] ?? ($_SERVER['HTTP_REFERER'] ?? '');
if ($origin !== '' && !in_array(strtolower((string) parse_url($origin, PHP_URL_HOST)), SITE_HOSTS, true)) done();

$ua = (string) ($_SERVER['HTTP_USER_AGENT'] ?? '');
if ($ua === '' || preg_match('~bot|crawl|spider|slurp|preview|headless|lighthouse|pagespeed|monitor|uptime|curl|wget|python|go-http|node|axios|scrapy|facebookexternalhit|zap~i', $ua)) done();

$body = json_decode((string) file_get_contents('php://input', false, null, 0, 2048), true);
if (!is_array($body)) done();

// Page: a plain site path only, no query string. Anything else is dropped.
$page = (string) ($body['p'] ?? '');
if (!preg_match('~^/[a-z0-9/_.-]{0,80}$~i', $page)) done();
$page = strtolower($page);
if ($page === '/index.html') $page = '/';

// Referrer: keep the other site's hostname only, never the full address.
$ref = '';
$refHost = strtolower((string) parse_url((string) ($body['r'] ?? ''), PHP_URL_HOST));
if ($refHost !== '' && !in_array($refHost, SITE_HOSTS, true) && preg_match('~^[a-z0-9.-]{1,80}$~', $refHost)) {
    $ref = preg_replace('~^www\.~', '', $refHost);
}

$device = preg_match('~Mobi|Android|iPhone|iPad~i', $ua) ? 'mobile' : 'desktop';

// Storage: beside public_html if the host allows it, else a folder .htaccess already 404s.
$dir = dirname(rtrim((string) $_SERVER['DOCUMENT_ROOT'], '/')) . '/fcdc-stats';
if (!is_dir($dir) && !@mkdir($dir, 0700, true)) {
    $dir = __DIR__ . '/_private/stats';
    if (!is_dir($dir) && !@mkdir($dir, 0700, true)) done();
}

$now = new DateTimeImmutable('now', new DateTimeZone('America/New_York'));
$today = $now->format('Y-m-d');

// Daily key: made fresh each (Florida) day; yesterday's is overwritten and gone.
$saltFile = $dir . '/day.key';
$fh = @fopen($saltFile, 'c+');
if (!$fh) done();
flock($fh, LOCK_EX);
$saved = explode('|', (string) stream_get_contents($fh));
if (($saved[0] ?? '') === $today && strlen($saved[1] ?? '') === 64) {
    $salt = $saved[1];
} else {
    $salt = bin2hex(random_bytes(32));
    ftruncate($fh, 0);
    rewind($fh);
    fwrite($fh, $today . '|' . $salt);
}
flock($fh, LOCK_UN);
fclose($fh);

// Behind a proxy/CDN the visitor's address arrives in X-Forwarded-For.
$fwd = trim(explode(',', (string) ($_SERVER['HTTP_X_FORWARDED_FOR'] ?? ''))[0]);
$ip = $fwd !== '' ? $fwd : (string) ($_SERVER['REMOTE_ADDR'] ?? '');
$visitor = substr(hash('sha256', $salt . '|' . $ip . '|' . $ua), 0, 12);

$file = $dir . '/' . $now->format('Y-m') . '.csv';
if (is_file($file) && filesize($file) > MAX_MONTH_BYTES) done();

$out = @fopen($file, 'a');
if ($out) {
    flock($out, LOCK_EX);
    fputcsv($out, [gmdate('Y-m-d\TH:i:s\Z'), $page, $ref, $visitor, $device], ',', '"', '');
    flock($out, LOCK_UN);
    fclose($out);
}
done();
