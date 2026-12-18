import os

os.environ["HTTP_PROXY"] = "http://10.10.10.10:8000"
os.environ["HTTPS_PROXY"] = "http://10.10.10.10:1212"

from mext import Mext

site_url = 'https://hivetoons.org/'
manga_url = 'https://hivetoons.org/series/lookism'
chapter_url = 'https://hivetoons.org/series/lookism/chapter-638'

# Initialize
me = Mext()

# To get manga
manga = me.get_manwha(manga_url)

# To get manga list
manga_list = me.get_manwha_list(site_url)

# To get one particular chapter
chapter = me.get_chapter(chapter_url)

# Pass manga url to get chapter list belonging to manga
chapter_list = me.get_manwha_chapters(manga_url)