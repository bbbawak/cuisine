# Requirements: pip install requests beautifulsoup4

import requests  # pip install requests
import json
import os
from bs4 import BeautifulSoup  # pip install beautifulsoup4

# Wikipedia URLs for lists of dishes
urls = [
    'https://en.wikipedia.org/wiki/List_of_dishes',
    'https://en.wikipedia.org/wiki/List_of_African_dishes',
    'https://en.wikipedia.org/wiki/List_of_Asian_dishes',
    'https://en.wikipedia.org/wiki/List_of_European_dishes',
    'https://en.wikipedia.org/wiki/List_of_American_dishes',
    'https://en.wikipedia.org/wiki/List_of_Oceanian_dishes',
    'https://en.wikipedia.org/wiki/List_of_Indian_dishes',
    'https://en.wikipedia.org/wiki/List_of_Italian_dishes',
    'https://en.wikipedia.org/wiki/List_of_Chinese_dishes',
    'https://en.wikipedia.org/wiki/List_of_Mexican_dishes',
    'https://en.wikipedia.org/wiki/List_of_French_dishes',
    'https://en.wikipedia.org/wiki/List_of_Thai_dishes',
    'https://en.wikipedia.org/wiki/List_of_Japanese_dishes',
    'https://en.wikipedia.org/wiki/List_of_Middle_Eastern_dishes',
]

def fetch_dishes_from_url(url):
    print(f"Fetching: {url}")
    r = requests.get(url)
    soup = BeautifulSoup(r.text, 'html.parser')
    dishes = set()
    # Find all list items in content
    for li in soup.select('div.mw-parser-output ul li'):
        a = li.find('a')
        if a and a.get('href', '').startswith('/wiki/') and not a.get('href').startswith('/wiki/List_'):
            name = a.get_text().strip()
            # Filter out non-dish entries
            if 2 < len(name) < 60 and not any(x in name.lower() for x in ['list of', 'cuisine', 'portal', 'table of', 'outline']):
                dishes.add(name)
    return dishes

def main():
    all_dishes = set()
    for url in urls:
        all_dishes.update(fetch_dishes_from_url(url))
    print(f"Total unique dishes found: {len(all_dishes)}")
    # Sort and save
    dishes_list = sorted(all_dishes)
    os.makedirs('backend/data', exist_ok=True)
    with open('backend/data/dishes.json', 'w', encoding='utf-8') as f:
        json.dump(dishes_list, f, ensure_ascii=False, indent=2)
    print("Saved to backend/data/dishes.json")

if __name__ == '__main__':
    main() 