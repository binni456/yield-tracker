#!/usr/bin/env python3
"""src/ 의 화면 원본으로 두 가지 결과물을 만든다.

  index.html                 체험판 한 파일 (GitHub Pages용, 서버 없이 동작)
  server/public/index.html   사내 서버판 화면
"""
import os

ROOT = os.path.dirname(os.path.abspath(__file__))
HEAD = """<!doctype html><html lang="ko"><head><meta charset="utf-8">\
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\
<style>:root{color-scheme:light;box-sizing:border-box;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}\
body{margin:0;padding:0;font:14px -apple-system,BlinkMacSystemFont,"Malgun Gothic",sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>
"""


def read(path):
    with open(os.path.join(ROOT, path), encoding="utf-8") as f:
        return f.read()


def write(path, text):
    with open(os.path.join(ROOT, path), "w", encoding="utf-8", newline="\n") as f:
        f.write(text)
    print("만듦:", path, len(text))


def fill(text, mark, value):
    if text.count(mark) != 1:
        raise SystemExit("표시를 한 번만 찾아야 합니다: " + mark)
    return text.replace(mark, value)


def script(text):
    if "</script" in text.lower():
        raise SystemExit("스크립트 안에 </script 가 있습니다")
    return "<script>" + text + "</script>\n"


def main():
    sample = read("src/sample-data.js")
    page = read("src/index.html")
    page = fill(page, "/*{{yield-rules.js}}*/", read("src/yield-rules.js"))
    page = fill(page, "/*{{sample-data.js}}*/", sample)
    demo = fill(read("src/demo-backend.js"), "/*{{sample-data.js}}*/", sample)
    vendor, shim = read("server/public/vendor/xlsx.full.min.js"), read("server/public/shim.js")

    linked = '<script src="vendor/xlsx.full.min.js"></script>\n<script src="shim.js"></script>\n'
    write("server/public/index.html", HEAD + fill(page, "<!--{{scripts}}-->", linked) + "</html>\n")
    write("index.html", HEAD + fill(page, "<!--{{scripts}}-->", script(vendor) + script(demo) + script(shim)) + "</html>\n")


if __name__ == "__main__":
    main()
