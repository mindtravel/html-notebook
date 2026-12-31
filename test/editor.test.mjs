// What the keys do in a page that is written in. One case after another: a page, the words the cursor is in and how far, what is pressed, and what the file says then.
// Each is also undone to the last letter and done again, and what is on the screen is what the file says when it is read anew.
import assert from 'node:assert/strict';
import test from 'node:test';
import { anew, launch, seen, settled, tab } from './editor.mjs';

const LOOKS = '<style>.card,td{border:1px solid;background:#eee;padding:4px}h2{border-bottom:1px solid}code,.tag{background:#eee;color:red}.flex{display:flex}#a{color:green}.icon{display:inline-block;width:8px;height:8px;background:red}</style>';
/** Picks so [many] letters. */
const over = (many, key = 'ArrowRight') => Array(many).fill('Shift+' + key);
const li = '<ul><li>甲</li><li>乙<ul><li>丙</li></ul></li><li>丁</li></ul>', table = '<table><tr><td>格一</td><td>格二</td></tr><tr><td>格三</td><td></td></tr></table>';
/** A key by its name, letters as they are, `{ text }` that is pasted; a list is what an input method shows before the words, and then these. `null` for a file that is as it may be. */
const cases = {
  'a letter': ['<p>一二</p>', ['一二', 1], 'x', '<p>一x二</p>'],
  'a letter in bold words': ['<p>大<b class="k">标题</b>后</p>', ['标题', 1], 'x', '<p>大<b class="k">标x题</b>后</p>'],
  'over bold words': ['<p>大<b class="k">标题</b>后</p>', ['标题', 0], ...over(2), 'x', 'y', '<p>大<b class="k">xy</b>后</p>'],
  'over plain and bold words': ['<p>大<b class="k">标题</b>后</p>', ['大', 0], ...over(2), 'x', 'y', '<p><b class="k">xy题</b>后</p>'],
  'over plain words and a label': ['<p>大<span class="tag">标题</span>后</p>', ['大', 0], ...over(2), 'x', '<p><span class="tag">x题</span>后</p>'],
  'over bold and plain words': ['<p>大<b class="k">标题</b>后面</p>', ['标题', 1], ...over(2), 'x', '<p>大<b class="k">标x</b>面</p>'],
  'bold words deleted, and others written': ['<p>大<b class="k">标题</b>后</p>', ['标题', 2], 'Backspace', 'Backspace', 'x', '<p>大<b class="k">x</b>后</p>'],
  'bold words deleted': ['<p>大<b class="k">标题</b>后</p>', ['标题', 2], 'Backspace', 'Backspace', '<p>大后</p>'],
  'bold words deleted, and one more letter': ['<p>大<b class="k">标题</b>后</p>', ['标题', 2], 'Backspace', 'Backspace', 'Backspace', 'x', '<p>x后</p>'],
  'the last letter of a link': ['<ul><li><a href="x">标题</a></li></ul>', ['标题', 2], 'Backspace', 'x', 'y', '<ul><li><a href="x">标xy</a></li></ul>'],
  'all words of a link': ['<p>见<a href="x">标题</a>。</p>', ['标题', 0], ...over(2), 'x', 'y', 'z', '<p>见<a href="x">xyz</a>。</p>'],
  'all words of a link, deleted first': ['<ul><li><a href="x">标题</a></li></ul>', ['标题', 2], 'Backspace', 'Backspace', 'x', 'y', '<ul><li><a href="x">xy</a></li></ul>'],
  'behind a link': ['<ul><li><a href="x">标题</a></li></ul>', ['标题', 2], 'x', 'y', '<ul><li><a href="x">标题</a>xy</li></ul>'],
  'the last letter of a link, then Enter': ['<ul><li><a href="x">标题</a></li></ul>', ['标题', 2], 'Backspace', 'x', 'Enter', 'y', '<ul><li><a href="x">标x</a></li><li>y</li></ul>'],
  'a link deleted, then Enter': ['<ul><li><a href="x">标题</a></li><li>后</li></ul>', ['标题', 2], 'Backspace', 'Backspace', 'Enter', 'y', '<ul><li><br></li><li>y</li><li>后</li></ul>'],
  'code deleted up to the start of its line': ['<pre>ab\ncd</pre>', ['cd', 2], 'Backspace', 'Backspace', 'x', '<pre>ab\nx</pre>'],
  'the last line of code deleted': ['<pre>ab\ncd</pre>', ['cd', 2], 'Backspace', 'Backspace', '<pre>ab\n</pre>'],
  'the label in a cell': ['<table><tr><td><span class="tag">草稿</span></td></tr></table>', ['草稿', 0], ...over(2), 'x', 'y', '<table><tr><td><span class="tag">xy</span></td></tr></table>'],
  'bold words deleted at once, and others written': ['<p>大<b class="k">标题</b>后</p>', ['标题', 0], ...over(2), 'Delete', 'x', '<p>大<b class="k">x</b>后</p>'],
  'all of a bold line': ['<p><b>标题</b></p>', ['标题', 2], 'Backspace', 'Backspace', 'x', '<p><b>x</b></p>'],
  'bold: a line': ['<p>一二</p>', ['一二', 0], 'Control+a', 'Control+b', '<p><b>一二</b></p>'],
  'bold: two letters': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', '<p>一<b>二三</b>四</p>'],
  'bold: picked backwards': ['<p>一二三四</p>', ['一二', 3], ...over(2, 'ArrowLeft'), 'Control+b', '<p>一<b>二三</b>四</p>'],
  'bold, and no longer: nothing is changed': ['<p>一&nbsp;二&mdash;三 &amp; 四\n  五</p>', ['二', 0], ...over(3), 'Control+b', 'Control+b', '<p>一&nbsp;二&mdash;三 &amp; 四\n  五</p>'],
  'bold: the words beside it stay as they are written': ['<p>\n  一&nbsp;二&mdash;三 &amp; 四\n  五&lt;\n</p>', ['二', 0], ...over(1), 'Control+b', '<p>\n  一&nbsp;<b>二</b>&mdash;三 &amp; 四\n  五&lt;\n</p>'],
  'bold: signs that are written in another way': ['<p>一二&mdash;三 &amp; 四</p>', ['一二', 1], ...over(5), 'Control+b', '<p>一<b>二&mdash;三 &amp;</b> 四</p>'],
  'italic': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+i', '<p>一<i>二三</i>四</p>'],
  'bold and italic': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', 'Control+i', '<p>一<b><i>二三</i></b>四</p>'],
  'bold and italic, then only italic': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', 'Control+i', 'Control+b', '<p>一<i>二三</i>四</p>'],
  'no longer bold': ['<p>大<b>标题</b>后</p>', ['标题', 0], ...over(2), 'Control+b', '<p>大标题后</p>'],
  'no longer bold: one letter of three': ['<p>大<strong>标题字</strong>后</p>', ['标题', 1], ...over(1), 'Control+b', '<p>大<strong>标</strong>题<strong>字</strong>后</p>'],
  'no longer bold, and bold again': ['<p>大<b>标题字</b>后</p>', ['标题', 1], ...over(1), 'Control+b', 'Control+b', '<p>大<b>标</b><b>题</b><b>字</b>后</p>'],
  'bold: half of it was': ['<p>大<b>标题</b>后面</p>', ['标题', 1], ...over(2), 'Control+b', '<p>大<b>标题</b><b>后</b>面</p>'],
  'bold: half of it was, twice': ['<p>大<b>标题</b>后面</p>', ['标题', 1], ...over(2), 'Control+b', 'Control+b', '<p>大<b>标</b>题后面</p>'],
  'no longer bold: a tag with a class stays': ['<p>大<b class="k">标题</b>后</p>', ['标题', 0], ...over(2), 'Control+b', '<p>大<b class="k"><span style="font-weight:normal">标题</span></b>后</p>'],
  'no longer bold: a tag with a class, and bold again': ['<p>大<b class="k">标题</b>后</p>', ['标题', 0], ...over(2), 'Control+b', 'Control+b', '<p>大<b class="k">标题</b>后</p>'],
  'no longer bold: in a heading': ['<h2>大标题</h2>', ['大标题', 1], ...over(2), 'Control+b', '<h2>大<span style="font-weight:normal">标题</span></h2>'],
  'no longer bold: in a heading, and bold again': ['<h2>大标题</h2>', ['大标题', 1], ...over(2), 'Control+b', 'Control+b', '<h2>大标题</h2>'],
  'no longer bold: in a heading, and one letter bold again': ['<h2>大标题</h2>', ['大标题', 0], ...over(3), 'Control+b', 'ArrowLeft', 'ArrowRight', ...over(1), 'Control+b', '<h2><span style="font-weight:normal">大</span>标<span style="font-weight:normal">题</span></h2>'],
  'bold: over a link': ['<p>一二<a href="x">链接</a>三四</p>', ['一二', 1], ...over(4), 'Control+b', '<p>一<b>二</b><a href="x"><b>链接</b></a><b>三</b>四</p>'],
  'no longer bold: a link in bold words': ['<p><b>一<a href="x">链接</a>二</b></p>', ['链接', 0], ...over(2), 'Control+b', '<p><b>一</b><a href="x">链接</a><b>二</b></p>'],
  'no longer bold: one letter of a link in bold words': ['<p><b>一<a href="x">链接</a>二</b></p>', ['链接', 0], ...over(1), 'Control+b', '<p><b>一</b><a href="x">链<b>接</b></a><b>二</b></p>'],
  'bold: two letters, one after the other': ['<p>一二三四</p>', ['一二', 0], ...over(1), 'Control+b', 'ArrowRight', ...over(1), 'Control+b', '<p><b>一二</b>三四</p>'],
  'bold: over a picture': ['<p>一<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">二三</p>', ['一', 0], ...over(3), 'Control+b', '<p><b>一</b><img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><b>二</b>三</p>'],
  'bold: over a formula': ['<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['设', 0], 'Control+a', 'Control+b', '<p><b>设</b><math><msqrt><mi>k</mi></msqrt></math><b>为数</b></p>'],
  'bold: and on behind it': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', 'ArrowRight', 'x', '<p>一<b>二三x</b>四</p>'],
  'bold: and other words in their place': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', 'x', 'y', '<p>一<b>xy</b>四</p>'],
  'bold: nothing is picked, so what is typed next': ['<p>一二</p>', ['一二', 1], 'Control+b', 'x', 'y', 'Control+b', 'z', '<p>一<b>xy</b>z二</p>'],
  'bold: nothing is picked, and nothing typed': ['<p>一二</p>', ['一二', 1], 'Control+b', 'ArrowRight', '<p>一二</p>'],
  'bold: at the end of a link': ['<p>看<a href="x">这里</a></p>', ['这里', 2], 'Control+b', 'x', '<p>看<a href="x">这里</a><b>x</b></p>'],
  'no longer italic: after Enter and Backspace': ['<p><i>甲乙</i>丙</p>', ['甲乙', 2], 'Enter', 'Backspace', 'Control+i', 'x', '<p><i>甲乙</i>x丙</p>'],
  'no longer bold: at the start of bold words': ['<p>一<b>二</b></p>', ['二', 0], 'Control+b', 'x', '<p>一<b>x</b><b>二</b></p>'],
  'no longer bold: behind bold words': ['<p><b>一</b>二</p>', ['二', 0], 'Control+b', 'x', '<p><b>一</b>x二</p>'],
  'bold: nothing is picked, then Enter and Backspace': ['<p>一二</p>', ['一二', 1], 'Control+b', 'Enter', 'Backspace', '<p>一二</p>'],
  'bold: beside a hard space': ['<p>one&nbsp;two\n   three &amp; four</p>', ['two', 0], 'Control+b', 'x', '<p>one&nbsp;<b>x</b>two\n   three &amp; four</p>'],
  'bold: beside a line break of the file': ['<p>one&nbsp;two\n   three &amp; four</p>', ['three', 0], 'Control+b', 'x', '<p>one&nbsp;two\n   <b>x</b>three &amp; four</p>'],
  'bold: beside a line break of the file, and nothing typed': ['<p>\n  one&nbsp;two\n   three &amp; four\n</p>', ['three', 0], 'Control+b', 'ArrowRight', '<p>\n  one&nbsp;two\n   three &amp; four\n</p>'],
  'bold: at the start of a paragraph': ['<p>\n  one&nbsp;two\n</p>', ['one', 0], 'Control+b', 'x', '<p>\n  <b>x</b>one&nbsp;two\n</p>'],
  'bold: at the end of a paragraph': ['<p>\n  one&nbsp;two\n</p>', ['two', 3], 'Control+b', 'x', '<p>\n  one&nbsp;two<b>x</b>\n</p>'],
  'italic: between a line break of the file and bold words': ['<p>one\n   <b>two</b></p>', ['two', 0], 'Control+i', 'x', '<p>one\n   <i>x</i><b>two</b></p>'],
  'bold: in the last line of code': ['<pre>ab\n\n</pre>', ['ab', 2], 'ArrowRight', 'Control+b', 'x', '<pre>ab\n<b>x</b>\n</pre>'],
  'italic: in a new line that is bold': ['<p><b>一</b></p>', ['一', 1], 'Enter', 'Control+i', 'x', '<p><b>一</b></p><p><b><i>x</i></b></p>'],
  'bold: behind a picture and a space': ['<p>一<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="> 二</p>', ['二', 0], 'Control+b', 'x', '<p>一<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="> <b>x</b>二</p>'],
  'no longer bold: at the end of bold words': ['<p>大<b>标题</b></p>', ['标题', 2], 'Control+b', 'x', '<p>大<b>标题</b>x</p>'],
  'bold: in a new line, and on in the next': ['<p>一</p>', ['一', 1], 'Enter', 'Control+b', 'x', 'Enter', 'y', '<p>一</p><p><b>x</b></p><p><b>y</b></p>'],
  'bold: Enter in between': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', 'ArrowLeft', 'ArrowRight', 'Enter', '<p>一<b>二</b></p><p><b>三</b>四</p>'],
  'bold: Enter in between, and Backspace': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', 'ArrowLeft', 'ArrowRight', 'Enter', 'Backspace', '<p>一<b>二三</b>四</p>'],
  'bold: and deleted': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', 'Backspace', '<p>一四</p>'],
  'underlined: only an agent does that': ['<p>一二</p>', ['一二', 0], 'Control+a', 'Control+u', '<p>一二</p>'],
  'bold: in a cell': [table, ['格二', 0], 'Control+a', 'Control+b', table.replace('格二', '<b>格二</b>')],
  'bold: in code': ['<pre>ab\ncd</pre>', ['cd', 0], ...over(1), 'Control+b', '<pre>ab\n<b>c</b>d</pre>'],
  'no longer bold: a space in between is neither': ['<p><b>一</b> <b>二</b></p>', ['一', 0], 'Control+a', 'Control+b', '<p>一 二</p>'],
  'Enter: at the end of a heading': ['<h2 id="a">标题</h2><p>下</p>', ['标题', 2], 'Enter', 'x', '<h2 id="a">标题</h2><h2>x</h2><p>下</p>'],
  'Enter: within a heading': ['<h2 id="a">标题</h2>', ['标题', 1], 'Enter', '<h2 id="a">标</h2><h2>题</h2>'],
  'Enter: at the start of a heading': ['<h2 id="a">标题</h2>', ['标题', 0], 'Enter', 'x', '<h2><br></h2><h2 id="a">x标题</h2>'],
  'Enter: within bold words': ['<p id="a" class="b"><b title="&amp;">大标题</b></p>', ['大标题', 1], 'Enter', '<p id="a" class="b"><b title="&amp;">大</b></p><p class="b"><b title="&amp;">标题</b></p>'],
  'Enter: at the end of bold words': ['<p class="b"><b title="&amp;">大标题</b></p>', ['大标题', 3], 'Enter', 'x', '<p class="b"><b title="&amp;">大标题</b></p><p class="b"><b title="&amp;">x</b></p>'],
  'Enter: at the end of a bold item with others below it': ['<ul><li><strong>甲</strong><ul><li>乙</li></ul></li></ul>', ['甲', 1], 'Enter', 'x', '<ul><li><strong>甲</strong></li><li><strong>x</strong><ul><li>乙</li></ul></li></ul>'],
  'Enter: at the end of small words in a cell': ['<table><tr><td>一<br><small>二</small></td></tr></table>', ['二', 1], 'Enter', 'x', '<table><tr><td>一<br><small>二<br>x</small></td></tr></table>'],
  'Enter: at the end of a link': ['<p>看<a href="x">这里</a></p>', ['这里', 2], 'Enter', 'x', '<p>看<a href="x">这里</a></p><p>x</p>'],
  'Enter and Backspace': ['<p>大<b>标题</b></p>', ['标题', 1], 'Enter', 'Backspace', '<p>大<b>标题</b></p>'],
  'Enter and Backspace: within two tags': ['<p>大<b>标<code>题目</code>尾</b>巴</p>', ['题目', 1], 'Enter', 'Backspace', 'x', '<p>大<b>标<code>题x目</code>尾</b>巴</p>'],
  'Enter and Backspace: behind a space': ['<p>one two</p>', ['two', 0], 'Enter', 'Backspace', '<p>one two</p>'],
  'Enter and Backspace: before a space': ['<p>one two</p>', ['one', 3], 'Enter', 'Backspace', '<p>one two</p>'],
  'Enter and Backspace: at a line break of the file': ['<p>one\n  two</p>', ['two', 0], 'Enter', 'Backspace', '<p>one\ntwo</p>'],
  'Backspace: two bold lines stay two tags': ['<p><b>一</b></p><p><b>二</b></p>', ['二', 0], 'Backspace', '<p><b>一</b><b>二</b></p>'],
  'Enter and Backspace: at the end': ['<p>大<b>标题</b></p>', ['标题', 2], 'Enter', 'Backspace', '<p>大<b>标题</b></p>'],
  'Backspace: into the heading above': ['<h2>周末：</h2><p><b>重点</b>是<a href="x">链接</a></p>', ['重点', 0], 'Backspace', '<h2>周末：<b>重点</b>是<a href="x">链接</a></h2>'],
  'Delete: at the end of a line': ['<p>\n  一\n</p>\n<p>\n  二\n</p>', ['一', 1], 'Delete', '<p>\n  一二\n</p>\n'],
  'Enter: at the end of a list': [li, ['丁', 1], 'Enter', 'x', li.replace('丁</li>', '丁</li><li>x</li>')],
  'Enter: at the end of an item with others below it': [li, ['乙', 1], 'Enter', 'x', li.replace('乙<ul>', '乙</li><li>x<ul>')],
  'Enter and Backspace: an item with others below it': [li, ['乙', 1], 'Enter', 'Backspace', li],
  'Enter: within an item with others below it': [li.replace('乙', '乙乙'), ['乙乙', 1], 'Enter', li.replace('乙', '乙</li><li>乙')],
  'Backspace: into the last item below the one above': [li, ['丁', 0], 'Backspace', '<ul><li>甲</li><li>乙<ul><li>丙丁</li></ul></li></ul>'],
  'Backspace: an item with others below it': [li, ['乙', 0], 'Backspace', '<ul><li>甲乙<ul><li>丙</li></ul></li><li>丁</li></ul>'],
  'Backspace: the only item below another': [li, ['丙', 0], 'Backspace', '<ul><li>甲</li><li>乙丙</li><li>丁</li></ul>'],
  'Backspace: all of an item with others below it': [li, ['乙', 1], 'Backspace', 'Backspace', 'x', '<ul><li>甲x<ul><li>丙</li></ul></li><li>丁</li></ul>'],
  'Enter twice: in a list': ['<ul><li>甲</li></ul><p>后</p>', ['甲', 1], 'Enter', 'Enter', 'x', '<ul><li>甲</li><li><br></li><li>x</li></ul><p>后</p>'],
  'Enter twice: in a list within a list': [li, ['丙', 1], 'Enter', 'Enter', 'x', li.replace('丙</li>', '丙</li><li><br></li><li>x</li>')],
  'Enter three times, and Backspace three times': [li, ['丙', 1], 'Enter', 'Enter', 'Enter', 'Backspace', 'Backspace', 'Backspace', 'x', li.replace('丙', '丙x')],
  'Enter three times': ['<p>一</p><p>二</p>', ['一', 1], 'Enter', 'Enter', 'Enter', 'x', '<p>一</p><p><br></p><p><br></p><p>x</p><p>二</p>'],
  'Enter: a line between a heading and a paragraph': ['<h2>标题</h2><p>下</p>', ['下', 0], 'Enter', 'ArrowUp', 'x', '<h2>标题</h2><p>x</p><p>下</p>'],
  'Enter: an item with an icon': ['<ul><li><span class="icon"></span>甲</li></ul>', ['甲', 1], 'Enter', 'x', '<ul><li><span class="icon"></span>甲</li><li><span class="icon"></span>x</li></ul>'],
  'Enter and Backspace: an item with an icon': ['<ul><li><span class="icon"></span>甲</li></ul>', ['甲', 1], 'Enter', 'Backspace', 'x', '<ul><li><span class="icon"></span>甲x</li></ul>'],
  'Backspace: two items with icons': ['<ul><li><span class="icon"></span>甲</li><li><span class="icon"></span>乙</li></ul>', ['乙', 0], 'Backspace', '<ul><li><span class="icon"></span>甲乙</li></ul>'],
  'Delete: two items with icons': ['<ul><li><span class="icon"></span>甲</li><li><span class="icon"></span>乙</li></ul>', ['甲', 1], 'Delete', '<ul><li><span class="icon"></span>甲乙</li></ul>'],
  'Enter: within a line with an icon': ['<p><i class="icon"></i>甲乙</p>', ['甲乙', 1], 'Enter', '<p><i class="icon"></i>甲</p><p><i class="icon"></i>乙</p>'],
  'Enter: at the start of a line with an icon': ['<p><i class="icon"></i>甲乙</p>', ['甲乙', 0], 'Enter', 'x', '<p><i class="icon"></i><br></p><p><i class="icon"></i>x甲乙</p>'],
  'Home: in a line with an icon': ['<p><i class="icon"></i>甲乙</p>', ['甲乙', 1], 'Home', 'x', '<p><i class="icon"></i>x甲乙</p>'],
  'Enter: a box to tick comes again, not ticked': ['<ul><li><input type="checkbox" checked> 甲</li></ul>', ['甲', 1], 'Enter', 'x', '<ul><li><input type="checkbox" checked> 甲</li><li><input type="checkbox">x</li></ul>'],
  'Enter: a box to tick in a label': ['<ul><li><label><input type="checkbox" checked=""> 甲</label></li></ul>', ['甲', 1], 'Enter', 'x', '<ul><li><label><input type="checkbox" checked=""> 甲</label></li><li><label><input type="checkbox">x</label></li></ul>'],
  'Enter: a dot that is drawn': ['<p><svg width="8" height="8"><circle cx="4" cy="4" r="4"/></svg>甲</p>', ['甲', 1], 'Enter', 'x', '<p><svg width="8" height="8"><circle cx="4" cy="4" r="4"/></svg>甲</p><p><svg width="8" height="8"><circle cx="4" cy="4" r="4"/></svg>x</p>'],
  'Enter: words that lie right in a div': ['<div class="k">甲</div><div class="k">乙</div>', ['甲', 1], 'Enter', 'x', '<div class="k">甲</div><div class="k">x</div><div class="k">乙</div>'],
  'Enter: in a column': ['<div class="flex" style="flex-direction:column"><p>一</p><p>二</p></div>', ['一', 1], 'Enter', 'x', '<div class="flex" style="flex-direction:column"><p>一</p><p>x</p><p>二</p></div>'],
  'Enter: an item with a border stays one box': ['<ul><li class="card">甲</li><li class="card">乙</li></ul>', ['甲', 1], 'Enter', 'x', '<ul><li class="card">甲<br>x</li><li class="card">乙</li></ul>'],
  'Enter: a label at the end of the line does not come again': ['<p>甲<span class="tag">新</span></p>', ['新', 1], 'Enter', 'x', '<p>甲<span class="tag">新</span></p><p>x</p>'],
  'Enter: behind a label in a cell': ['<table><tr><td>甲<span class="tag">新</span></td></tr></table>', ['新', 1], 'Enter', 'x', '<table><tr><td>甲<span class="tag">新</span><br>x</td></tr></table>'],
  'Enter: within a label in a cell': ['<table><tr><td>甲<span class="tag">新旧</span></td></tr></table>', ['新旧', 1], 'Enter', 'x', '<table><tr><td>甲<span class="tag">新<br>x旧</span></td></tr></table>'],
  'Enter: behind a label, with words after it': ['<p>甲<span class="tag">新</span>，乙</p>', ['新', 1], 'Enter', 'x', '<p>甲<span class="tag">新</span></p><p>x，乙</p>'],
  'Enter: before a label': ['<p>甲<span class="tag">新</span>乙</p>', ['新', 0], 'Enter', '<p>甲</p><p><span class="tag">新</span>乙</p>'],
  'Enter: behind a link, with words after it': ['<p>甲<a href="q">链</a>，乙</p>', ['链', 1], 'Enter', 'x', '<p>甲<a href="q">链</a></p><p>x，乙</p>'],
  'Enter: behind a link in a cell': ['<table><tr><td>甲<a href="q">链</a></td></tr></table>', ['链', 1], 'Enter', 'x', '<table><tr><td>甲<a href="q">链</a><br>x</td></tr></table>'],
  'Enter: behind bold words, with others after them': ['<p><b>题</b>：乙</p>', ['题', 1], 'Enter', '<p><b>题</b></p><p>：乙</p>'],
  'Enter and Backspace: behind bold words, with others after them': ['<p>甲 <b>题</b> 乙</p>', ['题', 1], 'Enter', 'Backspace', '<p>甲 <b>题</b> 乙</p>'],
  'Enter: a link with an icon': ['<ul><li><a href="q"><i class="icon"></i>链</a></li></ul>', ['链', 1], 'Enter', 'x', '<ul><li><a href="q"><i class="icon"></i>链</a></li><li><i class="icon"></i>x</li></ul>'],
  'Delete: code within bold words, after Enter': ['<ul><li>甲<b>乙<code>丙</code></b></li></ul>', ['丙', 0], 'Enter', 'Delete', '<ul><li>甲<b>乙</b></li><li><br></li></ul>'],
  'up and down: never into an icon': ['<p><i class="icon"></i>甲</p><p>乙</p>', ['甲', 1], 'Enter', 'ArrowDown', 'ArrowUp', 'Enter', 'x', '<p><i class="icon"></i>甲</p><p><i class="icon"></i><br></p><p><i class="icon"></i>x</p><p>乙</p>'],
  'up: from a line with an icon, all of it picked': ['<p>上</p><p><i class="icon"></i>甲乙</p>', ['甲乙', 1], 'Control+a', 'ArrowUp', 'x', '<p>x上</p><p><i class="icon"></i>甲乙</p>'],
  'behind a label': ['<p>甲<span class="tag">新</span></p>', ['新', 1], 'x', '<p>甲<span class="tag">新x</span></p>'],
  'before bold words': ['<p>大<b>标题</b></p>', ['标题', 0], 'x', '<p>大x<b>标题</b></p>'],
  'behind bold words, before others': ['<p>大<b>标题</b>后</p>', ['后', 0], 'x', '<p>大<b>标题x</b>后</p>'],
  'at the start of a line that begins bold': ['<p><b>标题</b>后</p>', ['标题', 0], 'x', '<p><b>x标题</b>后</p>'],
  'before a link': ['<p>见<a href="x">标题</a>。</p>', ['标题', 0], 'x', '<p>见x<a href="x">标题</a>。</p>'],
  'behind a link, before other words': ['<p>见<a href="x">标题</a>。</p>', ['。', 0], 'x', '<p>见<a href="x">标题</a>x。</p>'],
  'behind a link with bold words': ['<p>见<a href="x"><b>标题</b></a>。</p>', ['标题', 2], 'x', '<p>见<a href="x"><b>标题</b></a>x。</p>'],
  'behind a link in bold words': ['<p>见<b><a href="x">标题</a></b>。</p>', ['标题', 2], 'x', '<p>见<b><a href="x">标题</a>x</b>。</p>'],
  'Enter: an item with a paragraph': ['<ul><li><p>甲</p></li><li><p>乙</p></li></ul>', ['甲', 1], 'Enter', 'x', '<ul><li><p>甲</p></li><li><p>x</p></li><li><p>乙</p></li></ul>'],
  'Enter: the first of two paragraphs in an item': ['<ul><li><p>甲乙</p><p>丙</p></li></ul>', ['甲乙', 1], 'Enter', '<ul><li><p>甲</p></li><li><p>乙</p><p>丙</p></li></ul>'],
  'Enter: the second paragraph of an item': ['<ul><li><p>甲乙</p><p>丙</p></li></ul>', ['丙', 1], 'Enter', 'x', '<ul><li><p>甲乙</p><p>丙</p><p>x</p></li></ul>'],
  'Enter: at the end of a card': ['<div class="card">卡片</div>', ['卡片', 2], 'Enter', 'x', '<div class="card">卡片<br>x</div>'],
  'Enter: within a card': ['<div class="card">卡片</div>', ['卡片', 1], 'Enter', '<div class="card">卡<br>片</div>'],
  'Enter and Backspace: within a card': ['<div class="card">卡片</div>', ['卡片', 1], 'Enter', 'Backspace', '<div class="card">卡片</div>'],
  'Enter: within a paragraph with a border': ['<p class="card">卡片</p>', ['卡片', 1], 'Enter', '<p class="card">卡<br>片</p>'],
  'Enter: in a cell': [table, ['格一', 2], 'Enter', 'x', table.replace('格一', '格一<br>x')],
  'Enter: at the end of code': ['<pre>a\nb</pre>', ['a\nb', 3], 'Enter', 'x', '<pre>a\nb\nx</pre>'],
  'Enter: within code': ['<pre>ab</pre>', ['ab', 1], 'Enter', 'x', '<pre>a\nxb</pre>'],
  'Enter: in a row': ['<div class="flex"><p>一</p><p>二</p></div>', ['一', 1], 'Enter', 'x', '<div class="flex"><p>一<br>x</p><p>二</p></div>'],
  'Backspace: an empty line above': ['<p>一</p><p><br></p><p>二</p>', ['二', 0], 'Backspace', '<p>一</p><p>二</p>'],
  'Backspace: the only line of a card stays': ['<div class="card"><p>一</p></div><p>二</p>', ['一', 1], 'Backspace', 'Backspace', 'x', '<div class="card"><p>x</p></div><p>二</p>'],
  'Backspace: a table is in the way': [table + '<p>后</p>', ['后', 0], 'Backspace', table + '<p>后</p>'],
  'Backspace: all of an item': ['<ul><li>甲</li><li>乙</li></ul>', ['乙', 1], 'Backspace', 'Backspace', 'x', '<ul><li>甲x</li></ul>'],
  'Backspace: all of the only item': ['<p>上</p><ul><li>甲</li></ul>', ['甲', 1], 'Backspace', 'Backspace', 'x', '<p>上x</p>'],
  'right: on through the cells': ['<p>一</p><table><tr><td>格</td><td></td></tr></table><p>二</p>', ['一', 1], 'ArrowRight', 'x', 'ArrowRight', 'ArrowRight', 'y', 'ArrowRight', 'z', '<p>一</p><table><tr><td>x格</td><td>y</td></tr></table><p>z二</p>'],
  'left: to the line above': ['<p>一</p><p>二</p>', ['二', 0], 'ArrowLeft', 'x', '<p>一x</p><p>二</p>'],
  'up and down: through a table': [table + '<p>后后后</p>', ['格一', 2], 'ArrowDown', 'x', 'ArrowDown', 'ArrowUp', 'ArrowUp', 'y', table.replace('格三', '格三x').replace('格一', '格一y') + '<p>后后后</p>'],
  'up: from a line with a picture, all of it picked': ['<p>一<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">二</p><p>三<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">四</p>', ['三', 0], ...over(3), 'ArrowUp', 'x', '<p>x一<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">二</p><p>三<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">四</p>'],
  'a line of only a space': ['<p>\n  一\n</p><p>二</p>', ['一', 1], 'Backspace', ' ', '<p>\n  \n </p><p>二</p>'],
  'up and down: no short line is left out': ['<p>一二三四五六七八九</p><ul><li>甲<ul><li>乙</li></ul></li><li>丙</li></ul>', ['八九', 2], 'ArrowDown', 'x', 'ArrowDown', 'y', 'ArrowDown', 'z', 'ArrowUp', 'w', '<p>一二三四五六七八九</p><ul><li>甲x<ul><li>wy乙</li></ul></li><li>丙z</li></ul>'],
  'up and down: within a long line': ['<div style="width:60px"><p>一二三四五六七八</p><p>九</p></div>', ['一二', 1], 'ArrowDown', 'x', 'ArrowDown', 'ArrowDown', 'y', null],
  'Tab: into an empty cell': [table, ['格三', 2], 'Tab', 'x', table.replace('<td></td>', '<td>x</td>')],
  'Tab: nothing in a list': [li, ['乙', 1], 'Tab', 'x', li.replace('乙', '乙x')],
  'Tab: backwards': [table, ['格三', 0], 'Shift+Tab', 'x', table.replace('格二', '格二x')],
  'pasted: several lines into a list': ['<ul><li>甲</li></ul>', ['甲', 1], { text: 'x\r\ny\n\nz\n' }, '<ul><li>甲x</li><li>y</li><li>z</li></ul>'],
  'pasted: two lines within a paragraph': ['<p>一二</p>', ['一二', 1], { text: 'x\ny' }, '<p>一x</p><p>y二</p>'],
  'pasted: two lines into a heading': ['<h2>一二</h2>', ['一二', 1], { text: 'x\ny' }, '<h2>一x</h2><h2>y二</h2>'],
  'pasted: into code': ['<pre>ab</pre>', ['ab', 1], { text: 'x\n\n  y' }, '<pre>ax\n\n  yb</pre>'],
  'pasted: over plain and bold words': ['<p>大<b>标题</b>后面</p>', ['大', 0], ...over(3), { text: 'x' }, '<p>x后面</p>'],
  'the title of a fold': ['<details open><summary>题目</summary><p>里</p></details>', ['题目', 2], ' ', 'a', ' ', 'b', 'Enter', 'c', '<details open><summary>题目 a b<br>c</summary><p>里</p></details>'],
  'words that lie right in the page': ['一<br>二<p>三</p>四', ['二', 1], 'x', 'ArrowRight', 'y', 'ArrowDown', 'z', null],
  'an icon stays when its words are deleted': ['<ul><li><span class="icon"></span>甲</li></ul>', ['甲', 1], 'Backspace', 'x', '<ul><li><span class="icon"></span>x</li></ul>'],
  'Backspace: an icon within a line stays': ['<p>一<i class="icon"></i>二</p>', ['二', 1], 'Backspace', 'x', '<p>一<i class="icon"></i>x</p>'],
  'Delete: an icon within a line stays': ['<p>一<i class="icon"></i>二</p>', ['一', 1], 'Delete', 'x', '<p>一x<i class="icon"></i>二</p>'],
  'an empty item with a box to tick, all of it picked': ['<ul><li><input type="checkbox"> 甲</li></ul>', ['甲', 1], 'Enter', 'Control+a', 'x', '<ul><li><input type="checkbox"> 甲</li><li><input type="checkbox">x</li></ul>'],
  'over a formula: it stays': ['<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['设', 1], ...over(1), 'x', '<p>设x<math><msqrt><mi>k</mi></msqrt></math>为数</p>'],
  'Backspace: a formula stays, picked or not': ['<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['设', 1], ...over(1), 'Backspace', '<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>'],
  'over a line that begins with a formula': ['<p><math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['为数', 1], 'Control+a', 'x', '<p><math><msqrt><mi>k</mi></msqrt></math>x</p>'],
  'before a formula': ['<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['设', 1], 'x', '<p>设x<math><msqrt><mi>k</mi></msqrt></math>为数</p>'],
  'right: past a formula': ['<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['设', 1], 'ArrowRight', 'x', '<p>设<math><msqrt><mi>k</mi></msqrt></math>x为数</p>'],
  'Enter: at the end of an item with a formula': ['<ul><li>设<math><msqrt><mi>k</mi></msqrt></math>为数</li></ul>', ['为数', 2], 'Enter', 'x', '<ul><li>设<math><msqrt><mi>k</mi></msqrt></math>为数</li><li>x</li></ul>'],
  'Enter: before a formula': ['<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['设', 1], 'Enter', 'y', '<p>设</p><p>y<math><msqrt><mi>k</mi></msqrt></math>为数</p>'],
  'Enter and Backspace: before a formula': ['<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['设', 1], 'Enter', 'Backspace', '<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>'],
  'Backspace: a formula stays': ['<p>设<math><msqrt><mi>k</mi></msqrt></math>为数</p>', ['为数', 0], 'Backspace', 'x', '<p>设<math><msqrt><mi>k</mi></msqrt></math>x为数</p>'],
  'Backspace: a picture stays': ['<p>一<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">二</p>', ['二', 0], 'Backspace', 'x', '<p>一<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">x二</p>'],
  'Delete: words on both sides of a picture': ['<p>一<img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">二三</p>', ['一', 0], ...over(3), 'Delete', '<p><img width="9" height="9" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">三</p>'],
  'a word deleted at once': ['<p>one two</p>', ['two', 3], 'Control+Backspace', 'x', '<p>one x</p>'],
  'a word deleted, a space and another': ['<p>one two</p>', ['two', 3], 'Backspace', 'Backspace', 'Backspace', 'Backspace', ' ', 'x', '<p>one x</p>'],
  'Backspace: an emoji is one letter': ['<p>一👨‍👩‍👧</p>', ['👧', 2], 'Backspace', '<p>一</p>'],
  'Delete: an empty item with an empty one below it': ['<ul><li>零</li><li>一<ul><li>二</li></ul></li><li>三</li></ul>', ['二', 1], 'Backspace', 'ArrowUp', 'Backspace', 'Delete', 'x', '<ul><li>零</li><li>x</li><li>三</li></ul>'],
  'Backspace: an empty item with an empty one below it': ['<ul><li>零</li><li>一<ul><li>二</li></ul></li><li>三</li></ul>', ['二', 1], 'Backspace', 'ArrowUp', 'Backspace', 'Backspace', 'x', '<ul><li>零x<ul><li><br></li></ul></li><li>三</li></ul>'],
  'Backspace: the last line of a card': ['<p class="card">一</p>', ['一', 1], 'Enter', 'x', 'Backspace', 'y', 'Backspace', 'Backspace', 'z', '<p class="card">一z</p>'],
  'signs stay as they are written': ['<p>a &amp; b&nbsp;&mdash; &lt;c&gt; 5 < 6 尾</p>', ['尾', 1], ' & <i>', '<p>a &amp; b\u00a0— &lt;c&gt; 5 &lt; 6 尾 &amp; &lt;i&gt;</p>'],
  'composed: within a paragraph': ['<p>段落</p>', ['段落', 1], ['n', 'ni', '你'], ['h', 'hao', '好'], '<p>段你好落</p>'],
  'composed: within a heading, then Enter': ['<h2>标题</h2><p>下</p>', ['标题', 1], ['n', 'ni', '你'], 'Enter', ['h', 'hao', '好'], '<h2>标你</h2><h2>好题</h2><p>下</p>'],
  'composed: in a new line that is bold': ['<p><b>标题</b></p>', ['标题', 2], 'Enter', ['n', 'ni', '你'], ['h', '好'], '<p><b>标题</b></p><p><b>你好</b></p>'],
  'composed: in a new bold item with others below it': ['<ul><li><b>甲</b><ul><li>乙</li></ul></li></ul>', ['甲', 1], 'Enter', ['n', 'ni', '你'], ['h', '好'], '<ul><li><b>甲</b></li><li><b>你好</b><ul><li>乙</li></ul></li></ul>'],
  'composed: in a new line with an icon': ['<p><i class="icon"></i>甲</p>', ['甲', 1], 'Enter', ['n', 'ni', '你'], 'Home', ['h', '好'], '<p><i class="icon"></i>甲</p><p><i class="icon"></i>好你</p>'],
  'composed: behind bold words': ['<p>大<b>标题</b>后</p>', ['后', 0], ['n', 'ni', '你'], '<p>大<b>标题你</b>后</p>'],
  'composed: in a new line of a card': ['<div class="card">卡片</div>', ['卡片', 2], 'Enter', ['n', 'ni', '你'], ['h', '好'], '<div class="card">卡片<br>你好</div>'],
  'composed: in an empty cell': ['<table><tr><td>格</td><td></td></tr></table>', ['格', 1], 'ArrowRight', ['n', 'ni', '你'], ['h', '好'], '<table><tr><td>格</td><td>你好</td></tr></table>'],
  'composed: in new items': ['<ul><li>条</li></ul>', ['条', 1], 'Enter', ['n', 'ni', '你'], 'Enter', ['h', '好'], '<ul><li>条</li><li>你</li><li>好</li></ul>'],
  'composed: in the place of a letter': ['<p>上中下</p>', ['上中下', 1], ...over(1), ['n', 'ni', '你'], ['h', '好'], '<p>上你好下</p>'],
  'composed: in the place of bold and plain words': ['<p>大<b>标题</b>后面</p>', ['标题', 1], ...over(2), ['n', 'ni', '你'], ['h', '好'], '<p>大<b>标你好</b>面</p>'],
  'composed: in the place of a link': ['<ul><li><a href="x">标题</a></li></ul>', ['标题', 0], ...over(2), ['n', 'ni', '你'], ['h', 'hao', '好'], '<ul><li><a href="x">你好</a></li></ul>'],
  'composed: in a link, after a letter was deleted': ['<ul><li><a href="x">标题</a></li></ul>', ['标题', 2], 'Backspace', ['q', 'qi', '期'], ['t', '天'], '<ul><li><a href="x">标期天</a></li></ul>'],
  'composed: in the place of a label': ['<p>见 <span class="tag">草稿</span> 。</p>', ['草稿', 0], ...over(2), ['d', 'ding', '定'], ['g', '稿'], '<p>见 <span class="tag">定稿</span> 。</p>'],
  'composed: in the place of a line': ['<p>大<b>标题</b>后面</p>', ['标题', 1], 'Control+a', ['n', 'ni', '你'], ['h', '好'], '<p>你好</p>'],
  'composed: given up halfway': ['<p>段落</p>', ['段落', 1], ['n', 'ni', ''], '<p>段落</p>'],
  'composed: given up halfway, then another': ['<p>段落</p>', ['段落', 1], ['n', 'ni', ''], ['h', '好'], '<p>段好落</p>'],
  'composed: between Latin letters': ['<p>段落</p>', ['段落', 2], ['n', 'ni', '你'], 'a', 'b', ['h', '好'], 'Enter', 'c', '<p>段落你ab好</p><p>c</p>'],
  'composed: in the title of a fold': ['<details open><summary>折叠</summary><p>里面</p></details>', ['折叠', 2], 'a', ' ', 'b', ['n', 'ni', '你'], '<details open><summary>折叠a b你</summary><p>里面</p></details>'],
  'composed: in code': ['<pre>一\n二</pre>', ['二', 1], 'Enter', ['n', 'ni', '你'], '<pre>一\n二\n你</pre>'],
  'composed: in a line that was emptied': ['<p>旧的</p>', ['旧的', 2], 'Backspace', 'Backspace', ['n', 'ni', '你'], ['h', '好'], '<p>你好</p>'],
  'composed: bold, and no longer': ['<p>段落</p>', ['段落', 1], 'Control+b', ['n', 'ni', '你'], ['h', 'hao', '好'], 'Control+b', ['m', '吗'], '<p>段<b>你好</b>吗落</p>'],
  'composed: bold, and given up halfway': ['<p>段落</p>', ['段落', 1], 'Control+b', ['n', 'ni', ''], '<p>段落</p>'],
  'composed: bold in a new line, and on in the next': ['<p>一</p>', ['一', 1], 'Enter', 'Control+b', ['n', 'ni', '你'], 'Enter', ['h', '好'], '<p>一</p><p><b>你</b></p><p><b>好</b></p>'],
  'composed: no longer bold': ['<p>大<b>标题</b></p>', ['标题', 2], 'Control+b', ['n', 'ni', '你'], ['h', '好'], '<p>大<b>标题</b>你好</p>'],
  'composed: italic behind a link': ['<p>看<a href="x">这里</a></p>', ['这里', 2], 'Control+i', ['n', 'ni', '你'], '<p>看<a href="x">这里</a><i>你</i></p>'],
  'composed: in the place of words made bold': ['<p>一二三四</p>', ['一二', 1], ...over(2), 'Control+b', ['n', 'ni', '你'], ['h', '好'], '<p>一<b>你好</b>四</p>'],
  'composed: where the file has line breaks': ['<p>\n  段落\n</p>', ['段落', 2], ['n', 'ni', '你'], ['h', '好'], '<p>\n  段落你好\n</p>'],
};

test('what is typed, and with which keys, is in the file as it is on the screen, and nothing else in it changes', async () => {
  const browser = await launch(), left = Object.entries(cases), wrong = [];
  const one = async (it, [html, [word, off], ...keys], then) => {
    const { page, errors } = it, { says, frame } = await it.open(LOOKS + html);
    if (says !== 'Editing') return [says];
    await frame.evaluate(([word, off]) => {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const { data, parentElement } = walker.currentNode;
        if (!data.includes(word) || parentElement.closest('style')) continue;
        parentElement.closest('[contenteditable=true]').focus();
        return getSelection().collapse(walker.currentNode, data.indexOf(word) + off);
      }
      throw Error('No ' + word);
    }, [word, off]);
    const composed = keys.some(Array.isArray), input = composed && await page.context().newCDPSession(page);
    for (const key of keys) {
      if (Array.isArray(key)) {
        for (const text of key.slice(0, -1)) await input.send('Input.imeSetComposition', { text, selectionStart: text.length, selectionEnd: text.length });
        if (key.at(-1)) await input.send('Input.insertText', { text: key.at(-1) }); else await input.send('Input.imeSetComposition', { text: '', selectionStart: 0, selectionEnd: 0 });
      } else if (key.text) await frame.evaluate((text) => {
        const data = new DataTransfer(), at = getSelection().anchorNode;
        data.setData('text/plain', text);
        data.setData('text/html', `<b>${text}</b>`);
        (at.nodeType === 1 ? at : at.parentElement).dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, key.text);
      else if (/^[A-Z][a-z]+|^Control|^Shift/.test(key)) await page.keyboard.press(key); else await page.keyboard.type(key);
      // Nobody begins the next word within the same frame.
      if (composed) await settled(frame);
    }
    const why = [], is = (what, got, want) => { if (got !== want) why.push(`${what}\n    ${got.replace(LOOKS, '')}\n  instead of\n    ${want.replace(LOOKS, '')}`); };
    const text = await it.save(), screen = await frame.evaluate(seen), file = await anew(page, text);
    if (then !== null) is('the file says', text, LOOKS + then);
    for (const what of ['looks', 'lines']) is(`other ${what} in the file:`, file[what], screen[what]);
    for (let i = 0; i < 16; i++) await page.keyboard.press('Control+z');
    is('undone it says', await it.save(), LOOKS + html);
    for (let i = 0; i < 16; i++) await page.keyboard.press('Control+y');
    is('done again it says', await it.save(), text);
    return [...why, ...errors.splice(0)];
  };
  try {
    await Promise.all(Array.from({ length: 8 }, async () => {
      const it = await tab(browser);
      while (left.length) {
        const [name, all] = left.shift(), why = await one(it, all.slice(0, -1), all.at(-1));
        if (why.length) wrong.push(`${name}: ${why.join('\n  ')}`);
      }
    }));
  } finally { await browser.close(); }
  assert.deepEqual(wrong, []);
});
