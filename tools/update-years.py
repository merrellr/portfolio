"""Updates the years of experience on the site for the current year: 26 years in 2026 (product since 2000),
22 of them full time in healthcare (since 2004). Rewrites the numbers marked data-yrs="all" or data-yrs="hc",
and "NN years of experience" in the pages' search and social descriptions.
Runs each January from .github/workflows/update-years.yml; by hand:   python3 tools/update-years.py [year]"""
import datetime
import glob
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SINCE = {"all": 2000, "hc": 2004}


def update(html, year):
    n = {k: year - v for k, v in SINCE.items()}
    # <span data-yrs="all">26</span>
    html = re.sub(r'(<span data-yrs="(all|hc)">)\d+(</span>)',
                  lambda m: f"{m.group(1)}{n[m.group(2)]}{m.group(3)}", html)
    # <b data-yrs="hc" data-count="22" data-suffix=" yrs">22 yrs</b>
    html = re.sub(r'(<b data-yrs="(all|hc)" data-count=")\d+(" data-suffix="([^"]*)">)\d+(\4</b>)',
                  lambda m: f"{m.group(1)}{n[m.group(2)]}{m.group(3)}{n[m.group(2)]}{m.group(5)}", html)
    # <meta ... content="... 26 years of experience ...">
    html = re.sub(r'(<meta [^>]*content="[^"]*?)\b\d+ years of experience',
                  lambda m: f"{m.group(1)}{n['all']} years of experience", html)
    return html


if __name__ == "__main__":
    year = int(sys.argv[1]) if len(sys.argv) > 1 else datetime.date.today().year
    for page in sorted(glob.glob(os.path.join(ROOT, "*.html"))):
        with open(page) as f:
            html = f.read()
        new = update(html, year)
        if new != html:
            with open(page, "w") as f:
                f.write(new)
            print("updated", os.path.basename(page))
