"""Plex NFO mode (Plex Media Server 1.43.1+ built-in NFO provider).

Run with: python -m pytest tests/test_plex_mode.py -v
"""

import os
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from unittest.mock import MagicMock, patch

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

sys.modules["stashapi"] = MagicMock()
sys.modules["stashapi.log"] = MagicMock()

import scene as scene_module
import utils.nfo as nfo_module
from utils.nfo import build_nfo_xml

IMG = "http://stash:9999/performer/7/image?t=123"


def make_scene():
    return {
        "id": "1",
        "title": "Title",
        "details": "Plot",
        "rating100": 80,
        "date": "2024-05-06",
        "studio": {"name": "Studio"},
        "performers": [
            {"name": "Jane", "image_path": IMG},
            {"name": "Nopic", "image_path": None},
        ],
        "tags": [{"name": "Tag"}],
        "files": [{"path": "/x/video.mp4"}],
        "paths": {"screenshot": "http://stash:9999/scene/1/screenshot?t=1"},
    }


def actors(xml):
    return ET.fromstring(xml.encode("utf-8")).findall("actor")


def genres(xml):
    return [g.text for g in ET.fromstring(xml.encode("utf-8")).findall("genre")]


def tags(xml):
    return [t.text for t in ET.fromstring(xml.encode("utf-8")).findall("tag")]


def settings(server="plex", **kw):
    s = {"media_server": server, "enable_actor_images": True, "dry_run": False}
    s.update(kw)
    return s


class TestPlexNfo(unittest.TestCase):
    def setUp(self):
        # IMG's host stands for a Stash at a public address
        p = patch.object(nfo_module, "_host_is_public", return_value=True)
        p.start()
        self.addCleanup(p.stop)

    def test_actor_blocks_have_name_role_order(self):
        xml = build_nfo_xml(make_scene(), settings(), "/x/video.mp4", api_key="")
        a = actors(xml)
        self.assertEqual([x.findtext("name") for x in a], ["Jane", "Nopic"])
        self.assertEqual([x.findtext("role") for x in a], ["Jane", "Nopic"])
        self.assertEqual([x.findtext("order") for x in a], ["0", "1"])

    def test_actor_thumb_is_stash_url_without_key(self):
        xml = build_nfo_xml(make_scene(), settings(), "/x/video.mp4", api_key="")
        a = actors(xml)
        self.assertEqual(a[0].findtext("thumb"), IMG)
        self.assertIsNone(a[1].find("thumb"))
        self.assertNotIn("apikey", xml.lower())

    def test_actor_thumb_omitted_when_stash_needs_auth(self):
        xml = build_nfo_xml(make_scene(), settings(), "/x/video.mp4", api_key="SECRET")
        self.assertIsNone(actors(xml)[0].find("thumb"))
        self.assertNotIn("SECRET", xml)

    def test_actor_thumb_omitted_when_actor_images_off(self):
        xml = build_nfo_xml(
            make_scene(), settings(enable_actor_images=False), "/x/video.mp4", api_key=""
        )
        self.assertIsNone(actors(xml)[0].find("thumb"))

    def test_poster_thumb_keeps_stem_poster_name(self):
        xml = build_nfo_xml(make_scene(), settings(), "/x/video.mp4", api_key="")
        thumb = ET.fromstring(xml.encode()).find("thumb")
        self.assertEqual(thumb.text, "video-poster.jpg")

    def test_media_server_case_insensitive(self):
        xml = build_nfo_xml(make_scene(), settings("Plex"), "/x/video.mp4", api_key="")
        self.assertEqual(actors(xml)[0].findtext("thumb"), IMG)

    def test_jellyfin_and_emby_unchanged(self):
        for server in ("jellyfin", "emby"):
            with tempfile.TemporaryDirectory() as d:
                s = settings(server, actor_metadata_path=d)
                with_key = build_nfo_xml(make_scene(), s, "/x/video.mp4", api_key="")
                default = build_nfo_xml(make_scene(), s, "/x/video.mp4")
                self.assertEqual(with_key, default)
                self.assertNotIn(IMG, with_key)


class TestPlexActorThumbHost(unittest.TestCase):
    """PMS refuses to fetch a caller-supplied image URL on a private address."""

    def setUp(self):
        nfo_module._warned.clear()
        nfo_module._PUBLIC_HOSTS.clear()

    def build(self, image_path):
        sc = make_scene()
        sc["performers"][0]["image_path"] = image_path
        with patch.object(nfo_module.log, "warning") as warn:
            xml = build_nfo_xml(sc, settings(), "/x/video.mp4", api_key="")
        return actors(xml)[0].find("thumb"), [c.args[0] for c in warn.call_args_list]

    def test_lan_stash_thumb_omitted_with_one_warning(self):
        thumb, warnings = self.build("http://10.20.30.40:9999/performer/7/image?t=1")
        self.assertIsNone(thumb)
        self.assertEqual(len(warnings), 1)
        self.assertIn("10.20.30.40", warnings[0])
        _, again = self.build("http://10.20.30.40:9999/performer/7/image?t=1")
        self.assertEqual(again, [])

    def test_public_stash_thumb_kept(self):
        url = "http://11.0.0.1:9999/performer/7/image?t=1"
        thumb, warnings = self.build(url)
        self.assertEqual(thumb.text, url)
        self.assertEqual(warnings, [])

    def test_ip_literals(self):
        for host in ("10.20.30.40", "192.168.1.2", "172.16.0.9", "127.0.0.1", "169.254.1.1",
                     "100.64.0.1", "::1", "fe80::1", "fd00::1", "0.0.0.0"):
            self.assertFalse(nfo_module._host_is_public(host), host)
        for host in ("11.0.0.1", "2a00:1::1"):
            self.assertTrue(nfo_module._host_is_public(host), host)
        self.assertFalse(nfo_module._host_is_public(""))
        self.assertFalse(nfo_module._host_is_public(None))

    def resolve(self, host, addresses):
        infos = [(0, 0, 0, "", (a, 0)) for a in addresses]
        with patch.object(nfo_module.socket, "getaddrinfo", return_value=infos) as gai:
            result = nfo_module._host_is_public(host)
        return result, gai

    def test_hostname_resolving_private_is_not_public(self):
        self.assertFalse(self.resolve("stash.lan", ["192.168.1.20"])[0])

    def test_hostname_resolving_public_is_public(self):
        self.assertTrue(self.resolve("stash.example", ["11.0.0.1"])[0])

    def test_hostname_with_any_private_address_is_not_public(self):
        self.assertFalse(self.resolve("mixed.example", ["11.0.0.1", "10.20.30.40"])[0])

    def test_unresolvable_hostname_is_not_public(self):
        with patch.object(nfo_module.socket, "getaddrinfo", side_effect=OSError("no such host")):
            self.assertFalse(nfo_module._host_is_public("nowhere.invalid"))

    def test_hostname_resolved_once(self):
        self.resolve("cached.example", ["11.0.0.1"])
        result, gai = self.resolve("cached.example", ["10.20.30.40"])
        self.assertTrue(result)
        gai.assert_not_called()


class TestPlexTagsAsGenres(unittest.TestCase):
    """Plex's NFO agent ignores <tag>; <genre> is its only tag-like field."""

    def scene(self, *names):
        sc = make_scene()
        sc["tags"] = [{"name": n} for n in names]
        return sc

    def test_plex_writes_tags_as_genres_after_adult(self):
        xml = build_nfo_xml(self.scene("Blonde", "Outdoor"), settings(), "/x/video.mp4", api_key="")
        self.assertEqual(genres(xml), ["Adult", "Blonde", "Outdoor"])
        self.assertEqual(tags(xml), ["Blonde", "Outdoor"])

    def test_duplicate_genres_dropped_case_insensitively(self):
        xml = build_nfo_xml(self.scene("adult", "Blonde", "blonde"), settings(), "/x/v.mp4", api_key="")
        self.assertEqual(genres(xml), ["Adult", "Blonde"])

    def test_genres_escaped(self):
        xml = build_nfo_xml(self.scene("A & B <x>"), settings(), "/x/v.mp4", api_key="")
        self.assertEqual(genres(xml), ["Adult", "A & B <x>"])

    def test_excluding_tag_keeps_only_adult(self):
        xml = build_nfo_xml(self.scene("Blonde"), settings(nfo_exclude_fields=["tag"]), "/x/v.mp4", api_key="")
        self.assertEqual(genres(xml), ["Adult"])
        self.assertEqual(tags(xml), [])

    def test_excluding_genre_writes_no_genres(self):
        xml = build_nfo_xml(self.scene("Blonde"), settings(nfo_exclude_fields=["genre"]), "/x/v.mp4", api_key="")
        self.assertEqual(genres(xml), [])
        self.assertEqual(tags(xml), ["Blonde"])

    def test_other_servers_keep_tags_out_of_genres(self):
        for server in ("jellyfin", "emby"):
            xml = build_nfo_xml(self.scene("Blonde"), settings(server), "/x/v.mp4")
            self.assertEqual(genres(xml), ["Adult"], server)


class TestPlexArtwork(unittest.TestCase):
    def run_scene(self, server):
        with tempfile.TemporaryDirectory() as d:
            video = os.path.join(d, "video.mp4")
            open(video, "w").close()
            s = scene_module
            with patch.object(s, "download_image") as dl, \
                 patch.object(s, "process_performer"), \
                 patch.object(s, "_" + "_hydrate_scene", side_effect=lambda sc, st: sc, create=True), \
                 patch.object(s, "_" + "_rename_videos", return_value=video, create=True), \
                 patch.object(s, "_" + "_write_nfo", create=True):
                s.process_scene(make_scene(), MagicMock(), settings(server), "KEY")
            return [os.path.basename(c.args[1]) for c in dl.call_args_list]

    def test_plex_downloads_poster_and_fanart(self):
        self.assertEqual(self.run_scene("plex"), ["video-poster.jpg", "video-fanart.jpg"])

    def test_other_servers_poster_only(self):
        for server in ("jellyfin", "emby"):
            self.assertEqual(self.run_scene(server), ["video-poster.jpg"])


if __name__ == "__main__":
    unittest.main()
