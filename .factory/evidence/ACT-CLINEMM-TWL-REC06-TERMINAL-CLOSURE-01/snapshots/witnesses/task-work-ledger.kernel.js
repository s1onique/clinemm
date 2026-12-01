(function(scope){
'use strict';

function F(arity, fun, wrapper) {
  wrapper.a = arity;
  wrapper.f = fun;
  return wrapper;
}

function F2(fun) {
  return F(2, fun, function(a) { return function(b) { return fun(a,b); }; })
}
function F3(fun) {
  return F(3, fun, function(a) {
    return function(b) { return function(c) { return fun(a, b, c); }; };
  });
}
function F4(fun) {
  return F(4, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return fun(a, b, c, d); }; }; };
  });
}
function F5(fun) {
  return F(5, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return fun(a, b, c, d, e); }; }; }; };
  });
}
function F6(fun) {
  return F(6, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return function(f) {
    return fun(a, b, c, d, e, f); }; }; }; }; };
  });
}
function F7(fun) {
  return F(7, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return function(f) {
    return function(g) { return fun(a, b, c, d, e, f, g); }; }; }; }; }; };
  });
}
function F8(fun) {
  return F(8, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return function(f) {
    return function(g) { return function(h) {
    return fun(a, b, c, d, e, f, g, h); }; }; }; }; }; }; };
  });
}
function F9(fun) {
  return F(9, fun, function(a) { return function(b) { return function(c) {
    return function(d) { return function(e) { return function(f) {
    return function(g) { return function(h) { return function(i) {
    return fun(a, b, c, d, e, f, g, h, i); }; }; }; }; }; }; }; };
  });
}

function A2(fun, a, b) {
  return fun.a === 2 ? fun.f(a, b) : fun(a)(b);
}
function A3(fun, a, b, c) {
  return fun.a === 3 ? fun.f(a, b, c) : fun(a)(b)(c);
}
function A4(fun, a, b, c, d) {
  return fun.a === 4 ? fun.f(a, b, c, d) : fun(a)(b)(c)(d);
}
function A5(fun, a, b, c, d, e) {
  return fun.a === 5 ? fun.f(a, b, c, d, e) : fun(a)(b)(c)(d)(e);
}
function A6(fun, a, b, c, d, e, f) {
  return fun.a === 6 ? fun.f(a, b, c, d, e, f) : fun(a)(b)(c)(d)(e)(f);
}
function A7(fun, a, b, c, d, e, f, g) {
  return fun.a === 7 ? fun.f(a, b, c, d, e, f, g) : fun(a)(b)(c)(d)(e)(f)(g);
}
function A8(fun, a, b, c, d, e, f, g, h) {
  return fun.a === 8 ? fun.f(a, b, c, d, e, f, g, h) : fun(a)(b)(c)(d)(e)(f)(g)(h);
}
function A9(fun, a, b, c, d, e, f, g, h, i) {
  return fun.a === 9 ? fun.f(a, b, c, d, e, f, g, h, i) : fun(a)(b)(c)(d)(e)(f)(g)(h)(i);
}

console.warn('Compiled in DEV mode. Follow the advice at https://elm-lang.org/0.19.2/optimize for better performance and smaller assets.');


var _JsArray_empty = [];

function _JsArray_singleton(value)
{
    return [value];
}

function _JsArray_length(array)
{
    return array.length;
}

var _JsArray_initialize = F3(function(size, offset, func)
{
    var result = new Array(size);

    for (var i = 0; i < size; i++)
    {
        result[i] = func(offset + i);
    }

    return result;
});

var _JsArray_initializeFromList = F2(function (max, ls)
{
    var result = new Array(max);

    for (var i = 0; i < max && ls.b; i++)
    {
        result[i] = ls.a;
        ls = ls.b;
    }

    result.length = i;
    return _Utils_Tuple2(result, ls);
});

var _JsArray_unsafeGet = F2(function(index, array)
{
    return array[index];
});

var _JsArray_unsafeSet = F3(function(index, value, array)
{
    var length = array.length;
    var result = new Array(length);

    for (var i = 0; i < length; i++)
    {
        result[i] = array[i];
    }

    result[index] = value;
    return result;
});

var _JsArray_push = F2(function(value, array)
{
    var length = array.length;
    var result = new Array(length + 1);

    for (var i = 0; i < length; i++)
    {
        result[i] = array[i];
    }

    result[length] = value;
    return result;
});

var _JsArray_foldl = F3(function(func, acc, array)
{
    var length = array.length;

    for (var i = 0; i < length; i++)
    {
        acc = A2(func, array[i], acc);
    }

    return acc;
});

var _JsArray_foldr = F3(function(func, acc, array)
{
    for (var i = array.length - 1; i >= 0; i--)
    {
        acc = A2(func, array[i], acc);
    }

    return acc;
});

var _JsArray_map = F2(function(func, array)
{
    var length = array.length;
    var result = new Array(length);

    for (var i = 0; i < length; i++)
    {
        result[i] = func(array[i]);
    }

    return result;
});

var _JsArray_indexedMap = F3(function(func, offset, array)
{
    var length = array.length;
    var result = new Array(length);

    for (var i = 0; i < length; i++)
    {
        result[i] = A2(func, offset + i, array[i]);
    }

    return result;
});

var _JsArray_slice = F3(function(from, to, array)
{
    return array.slice(from, to);
});

var _JsArray_appendN = F3(function(n, dest, source)
{
    var destLen = dest.length;
    var itemsToCopy = n - destLen;

    if (itemsToCopy > source.length)
    {
        itemsToCopy = source.length;
    }

    var size = destLen + itemsToCopy;
    var result = new Array(size);

    for (var i = 0; i < destLen; i++)
    {
        result[i] = dest[i];
    }

    for (var i = 0; i < itemsToCopy; i++)
    {
        result[i + destLen] = source[i];
    }

    return result;
});



// LOG

var _Debug_log_UNUSED = F2(function(tag, value)
{
	return value;
});

var _Debug_log = F2(function(tag, value)
{
	console.log(tag + ': ' + _Debug_toString(value));
	return value;
});


// TODOS

function _Debug_todo(moduleName, region)
{
	return function(message) {
		_Debug_crash(8, moduleName, region, message);
	};
}

function _Debug_todoCase(moduleName, region, value)
{
	return function(message) {
		_Debug_crash(9, moduleName, region, value, message);
	};
}


// TO STRING

function _Debug_toString_UNUSED(value)
{
	return '<internals>';
}

function _Debug_toString(value)
{
	return _Debug_toAnsiString(false, value);
}

function _Debug_toAnsiString(ansi, value)
{
	if (typeof value === 'function')
	{
		return _Debug_internalColor(ansi, '<function>');
	}

	if (typeof value === 'boolean')
	{
		return _Debug_ctorColor(ansi, value ? 'True' : 'False');
	}

	if (typeof value === 'number')
	{
		return _Debug_numberColor(ansi, value + '');
	}

	if (value instanceof String)
	{
		return _Debug_charColor(ansi, "'" + _Debug_addSlashes(value, true) + "'");
	}

	if (typeof value === 'string')
	{
		return _Debug_stringColor(ansi, '"' + _Debug_addSlashes(value, false) + '"');
	}

	if (typeof value === 'object' && '$' in value)
	{
		var tag = value.$;

		if (typeof tag === 'number')
		{
			return _Debug_internalColor(ansi, '<internals>');
		}

		if (tag[0] === '#')
		{
			var output = [];
			for (var k in value)
			{
				if (k === '$') continue;
				output.push(_Debug_toAnsiString(ansi, value[k]));
			}
			return '(' + output.join(',') + ')';
		}

		if (tag === 'Set_elm_builtin')
		{
			return _Debug_ctorColor(ansi, 'Set')
				+ _Debug_fadeColor(ansi, '.fromList') + ' '
				+ _Debug_toAnsiString(ansi, $elm$core$Set$toList(value));
		}

		if (tag === 'RBNode_elm_builtin' || tag === 'RBEmpty_elm_builtin')
		{
			return _Debug_ctorColor(ansi, 'Dict')
				+ _Debug_fadeColor(ansi, '.fromList') + ' '
				+ _Debug_toAnsiString(ansi, $elm$core$Dict$toList(value));
		}

		if (tag === 'Array_elm_builtin')
		{
			return _Debug_ctorColor(ansi, 'Array')
				+ _Debug_fadeColor(ansi, '.fromList') + ' '
				+ _Debug_toAnsiString(ansi, $elm$core$Array$toList(value));
		}

		if (tag === '::' || tag === '[]')
		{
			var output = '[';

			value.b && (output += _Debug_toAnsiString(ansi, value.a), value = value.b)

			for (; value.b; value = value.b) // WHILE_CONS
			{
				output += ',' + _Debug_toAnsiString(ansi, value.a);
			}
			return output + ']';
		}

		var output = '';
		for (var i in value)
		{
			if (i === '$') continue;
			var str = _Debug_toAnsiString(ansi, value[i]);
			var c0 = str[0];
			var parenless = c0 === '{' || c0 === '(' || c0 === '[' || c0 === '<' || c0 === '"' || str.indexOf(' ') < 0;
			output += ' ' + (parenless ? str : '(' + str + ')');
		}
		return _Debug_ctorColor(ansi, tag) + output;
	}

	if (typeof DataView === 'function' && value instanceof DataView)
	{
		return _Debug_stringColor(ansi, '<' + value.byteLength + ' bytes>');
	}

	if (typeof File !== 'undefined' && value instanceof File)
	{
		return _Debug_internalColor(ansi, '<' + value.name + '>');
	}

	if (typeof value === 'object')
	{
		var output = [];
		for (var key in value)
		{
			var field = key[0] === '_' ? key.slice(1) : key;
			output.push(_Debug_fadeColor(ansi, field) + ' = ' + _Debug_toAnsiString(ansi, value[key]));
		}
		if (output.length === 0)
		{
			return '{}';
		}
		return '{ ' + output.join(', ') + ' }';
	}

	return _Debug_internalColor(ansi, '<internals>');
}

function _Debug_addSlashes(str, isChar)
{
	var s = str
		.replace(/\\/g, '\\\\')
		.replace(/\n/g, '\\n')
		.replace(/\t/g, '\\t')
		.replace(/\r/g, '\\r')
		.replace(/\v/g, '\\v')
		.replace(/\0/g, '\\0');

	if (isChar)
	{
		return s.replace(/\'/g, '\\\'');
	}
	else
	{
		return s.replace(/\"/g, '\\"');
	}
}

function _Debug_ctorColor(ansi, string)
{
	return ansi ? '\x1b[96m' + string + '\x1b[0m' : string;
}

function _Debug_numberColor(ansi, string)
{
	return ansi ? '\x1b[95m' + string + '\x1b[0m' : string;
}

function _Debug_stringColor(ansi, string)
{
	return ansi ? '\x1b[93m' + string + '\x1b[0m' : string;
}

function _Debug_charColor(ansi, string)
{
	return ansi ? '\x1b[92m' + string + '\x1b[0m' : string;
}

function _Debug_fadeColor(ansi, string)
{
	return ansi ? '\x1b[37m' + string + '\x1b[0m' : string;
}

function _Debug_internalColor(ansi, string)
{
	return ansi ? '\x1b[36m' + string + '\x1b[0m' : string;
}

function _Debug_toHexDigit(n)
{
	return String.fromCharCode(n < 10 ? 48 + n : 55 + n);
}


// CRASH


function _Debug_crash_UNUSED(identifier)
{
	throw new Error('https://github.com/elm/core/blob/1.0.0/hints/' + identifier + '.md');
}


function _Debug_crash(identifier, fact1, fact2, fact3, fact4)
{
	switch(identifier)
	{
		case 0:
			throw new Error('What node should I take over? In JavaScript I need something like:\n\n    Elm.Main.init({\n        node: document.getElementById("elm-node")\n    })\n\nYou need to do this with any Browser.sandbox or Browser.element program.');

		case 1:
			throw new Error('Browser.application programs cannot handle URLs like this:\n\n    ' + document.location.href + '\n\nWhat is the root? The root of your file system? Try looking at this program with `elm reactor` or some other server.');

		case 2:
			var jsonErrorString = fact1;
			throw new Error('Problem with the flags given to your Elm program on initialization.\n\n' + jsonErrorString);

		case 3:
			var portName = fact1;
			throw new Error('There can only be one port named `' + portName + '`, but your program has multiple.');

		case 4:
			var portName = fact1;
			var problem = fact2;
			throw new Error('Trying to send an unexpected type of value through port `' + portName + '`:\n' + problem);

		case 5:
			throw new Error('Trying to use `(==)` on functions.\nThere is no way to know if functions are "the same" in the Elm sense.\nRead more about this at https://package.elm-lang.org/packages/elm/core/latest/Basics#== which describes why it is this way and what the better version will look like.');

		case 6:
			var moduleName = fact1;
			throw new Error('Your page is loading multiple Elm scripts with a module named ' + moduleName + '. Maybe a duplicate script is getting loaded accidentally? If not, rename one of them so I know which is which!');

		case 8:
			var moduleName = fact1;
			var region = fact2;
			var message = fact3;
			throw new Error('TODO in module `' + moduleName + '` ' + _Debug_regionToString(region) + '\n\n' + message);

		case 9:
			var moduleName = fact1;
			var region = fact2;
			var value = fact3;
			var message = fact4;
			throw new Error(
				'TODO in module `' + moduleName + '` from the `case` expression '
				+ _Debug_regionToString(region) + '\n\nIt received the following value:\n\n    '
				+ _Debug_toString(value).replace('\n', '\n    ')
				+ '\n\nBut the branch that handles it says:\n\n    ' + message.replace('\n', '\n    ')
			);

		case 10:
			throw new Error('Bug in https://github.com/elm/virtual-dom/issues');

		case 11:
			throw new Error('Cannot perform mod 0. Division by zero error.');
	}
}

function _Debug_regionToString(region)
{
	if (region.start.line === region.end.line)
	{
		return 'on line ' + region.start.line;
	}
	return 'on lines ' + region.start.line + ' through ' + region.end.line;
}



// EQUALITY

function _Utils_eq(x, y)
{
	for (
		var pair, stack = [], isEqual = _Utils_eqHelp(x, y, 0, stack);
		isEqual && (pair = stack.pop());
		isEqual = _Utils_eqHelp(pair.a, pair.b, 0, stack)
		)
	{}

	return isEqual;
}

function _Utils_eqHelp(x, y, depth, stack)
{
	if (x === y)
	{
		return true;
	}

	if (typeof x !== 'object' || x === null || y === null)
	{
		typeof x === 'function' && _Debug_crash(5);
		return false;
	}

	if (depth > 100)
	{
		stack.push(_Utils_Tuple2(x,y));
		return true;
	}

	/**/
	if (x.$ === 'Set_elm_builtin')
	{
		x = $elm$core$Set$toList(x);
		y = $elm$core$Set$toList(y);
	}
	if (x.$ === 'RBNode_elm_builtin' || x.$ === 'RBEmpty_elm_builtin')
	{
		x = $elm$core$Dict$toList(x);
		y = $elm$core$Dict$toList(y);
	}
	//*/

	/**_UNUSED/
	if (x.$ < 0)
	{
		x = $elm$core$Dict$toList(x);
		y = $elm$core$Dict$toList(y);
	}
	//*/

	for (var key in x)
	{
		if (!_Utils_eqHelp(x[key], y[key], depth + 1, stack))
		{
			return false;
		}
	}
	return true;
}

var _Utils_equal = F2(_Utils_eq);
var _Utils_notEqual = F2(function(a, b) { return !_Utils_eq(a,b); });



// COMPARISONS

// Code in Generate/JavaScript.hs, Basics.js, and List.js depends on
// the particular integer values assigned to LT, EQ, and GT.

function _Utils_cmp(x, y, ord)
{
	if (typeof x !== 'object')
	{
		return x === y ? /*EQ*/ 0 : x < y ? /*LT*/ -1 : /*GT*/ 1;
	}

	/**/
	if (x instanceof String)
	{
		var a = x.valueOf();
		var b = y.valueOf();
		return a === b ? 0 : a < b ? -1 : 1;
	}
	//*/

	/**_UNUSED/
	if (typeof x.$ === 'undefined')
	//*/
	/**/
	if (x.$[0] === '#')
	//*/
	{
		return (ord = _Utils_cmp(x.a, y.a))
			? ord
			: (ord = _Utils_cmp(x.b, y.b))
				? ord
				: _Utils_cmp(x.c, y.c);
	}

	// traverse conses until end of a list or a mismatch
	for (; x.b && y.b && !(ord = _Utils_cmp(x.a, y.a)); x = x.b, y = y.b) {} // WHILE_CONSES
	return ord || (x.b ? /*GT*/ 1 : y.b ? /*LT*/ -1 : /*EQ*/ 0);
}

var _Utils_lt = F2(function(a, b) { return _Utils_cmp(a, b) < 0; });
var _Utils_le = F2(function(a, b) { return _Utils_cmp(a, b) < 1; });
var _Utils_gt = F2(function(a, b) { return _Utils_cmp(a, b) > 0; });
var _Utils_ge = F2(function(a, b) { return _Utils_cmp(a, b) >= 0; });

var _Utils_compare = F2(function(x, y)
{
	var n = _Utils_cmp(x, y);
	return n < 0 ? $elm$core$Basics$LT : n ? $elm$core$Basics$GT : $elm$core$Basics$EQ;
});


// COMMON VALUES

var _Utils_Tuple0_UNUSED = 0;
var _Utils_Tuple0 = { $: '#0' };

function _Utils_Tuple2_UNUSED(a, b) { return { a: a, b: b }; }
function _Utils_Tuple2(a, b) { return { $: '#2', a: a, b: b }; }

function _Utils_Tuple3_UNUSED(a, b, c) { return { a: a, b: b, c: c }; }
function _Utils_Tuple3(a, b, c) { return { $: '#3', a: a, b: b, c: c }; }

function _Utils_chr_UNUSED(c) { return c; }
function _Utils_chr(c) { return new String(c); }


// RECORDS

function _Utils_update(oldRecord, updatedFields)
{
	var newRecord = {};

	for (var key in oldRecord)
	{
		newRecord[key] = oldRecord[key];
	}

	for (var key in updatedFields)
	{
		newRecord[key] = updatedFields[key];
	}

	return newRecord;
}


// APPEND

var _Utils_append = F2(_Utils_ap);

function _Utils_ap(xs, ys)
{
	// append Strings
	if (typeof xs === 'string')
	{
		return xs + ys;
	}

	// append Lists
	if (!xs.b)
	{
		return ys;
	}
	var root = _List_Cons(xs.a, ys);
	xs = xs.b
	for (var curr = root; xs.b; xs = xs.b) // WHILE_CONS
	{
		curr = curr.b = _List_Cons(xs.a, ys);
	}
	return root;
}



var _List_Nil_UNUSED = { $: 0 };
var _List_Nil = { $: '[]' };

function _List_Cons_UNUSED(hd, tl) { return { $: 1, a: hd, b: tl }; }
function _List_Cons(hd, tl) { return { $: '::', a: hd, b: tl }; }


var _List_cons = F2(_List_Cons);

function _List_fromArray(arr)
{
	var out = _List_Nil;
	for (var i = arr.length; i--; )
	{
		out = _List_Cons(arr[i], out);
	}
	return out;
}

function _List_toArray(xs)
{
	for (var out = []; xs.b; xs = xs.b) // WHILE_CONS
	{
		out.push(xs.a);
	}
	return out;
}

var _List_map2 = F3(function(f, xs, ys)
{
	for (var arr = []; xs.b && ys.b; xs = xs.b, ys = ys.b) // WHILE_CONSES
	{
		arr.push(A2(f, xs.a, ys.a));
	}
	return _List_fromArray(arr);
});

var _List_map3 = F4(function(f, xs, ys, zs)
{
	for (var arr = []; xs.b && ys.b && zs.b; xs = xs.b, ys = ys.b, zs = zs.b) // WHILE_CONSES
	{
		arr.push(A3(f, xs.a, ys.a, zs.a));
	}
	return _List_fromArray(arr);
});

var _List_map4 = F5(function(f, ws, xs, ys, zs)
{
	for (var arr = []; ws.b && xs.b && ys.b && zs.b; ws = ws.b, xs = xs.b, ys = ys.b, zs = zs.b) // WHILE_CONSES
	{
		arr.push(A4(f, ws.a, xs.a, ys.a, zs.a));
	}
	return _List_fromArray(arr);
});

var _List_map5 = F6(function(f, vs, ws, xs, ys, zs)
{
	for (var arr = []; vs.b && ws.b && xs.b && ys.b && zs.b; vs = vs.b, ws = ws.b, xs = xs.b, ys = ys.b, zs = zs.b) // WHILE_CONSES
	{
		arr.push(A5(f, vs.a, ws.a, xs.a, ys.a, zs.a));
	}
	return _List_fromArray(arr);
});

var _List_sortBy = F2(function(f, xs)
{
	return _List_fromArray(_List_toArray(xs).sort(function(a, b) {
		return _Utils_cmp(f(a), f(b));
	}));
});

var _List_sortWith = F2(function(f, xs)
{
	return _List_fromArray(_List_toArray(xs).sort(function(a, b) {
		var ord = A2(f, a, b);
		return ord === $elm$core$Basics$EQ ? 0 : ord === $elm$core$Basics$LT ? -1 : 1;
	}));
});



// MATH

var _Basics_add = F2(function(a, b) { return a + b; });
var _Basics_sub = F2(function(a, b) { return a - b; });
var _Basics_mul = F2(function(a, b) { return a * b; });
var _Basics_fdiv = F2(function(a, b) { return a / b; });
var _Basics_idiv = F2(function(a, b) { return (a / b) | 0; });
var _Basics_pow = F2(Math.pow);

var _Basics_remainderBy = F2(function(b, a) { return a % b; });

// https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/divmodnote-letter.pdf
var _Basics_modBy = F2(function(modulus, x)
{
	var answer = x % modulus;
	return modulus === 0
		? _Debug_crash(11)
		:
	((answer > 0 && modulus < 0) || (answer < 0 && modulus > 0))
		? answer + modulus
		: answer;
});


// TRIGONOMETRY

var _Basics_pi = Math.PI;
var _Basics_e = Math.E;
var _Basics_cos = Math.cos;
var _Basics_sin = Math.sin;
var _Basics_tan = Math.tan;
var _Basics_acos = Math.acos;
var _Basics_asin = Math.asin;
var _Basics_atan = Math.atan;
var _Basics_atan2 = F2(Math.atan2);


// MORE MATH

function _Basics_toFloat(x) { return x; }
function _Basics_truncate(n) { return n | 0; }
function _Basics_isInfinite(n) { return n === Infinity || n === -Infinity; }

var _Basics_ceiling = Math.ceil;
var _Basics_floor = Math.floor;
var _Basics_round = Math.round;
var _Basics_sqrt = Math.sqrt;
var _Basics_log = Math.log;
var _Basics_isNaN = isNaN;


// BOOLEANS

function _Basics_not(bool) { return !bool; }
var _Basics_and = F2(function(a, b) { return a && b; });
var _Basics_or  = F2(function(a, b) { return a || b; });
var _Basics_xor = F2(function(a, b) { return a !== b; });



var _String_cons = F2(function(chr, str)
{
	return chr + str;
});

function _String_uncons(string)
{
	var word = string.charCodeAt(0);
	return !isNaN(word)
		? $elm$core$Maybe$Just(
			0xD800 <= word && word <= 0xDBFF
				? _Utils_Tuple2(_Utils_chr(string[0] + string[1]), string.slice(2))
				: _Utils_Tuple2(_Utils_chr(string[0]), string.slice(1))
		)
		: $elm$core$Maybe$Nothing;
}

var _String_append = F2(function(a, b)
{
	return a + b;
});

function _String_length(str)
{
	return str.length;
}

var _String_map = F2(function(func, string)
{
	var len = string.length;
	var array = new Array(len);
	var i = 0;
	while (i < len)
	{
		var word = string.charCodeAt(i);
		if (0xD800 <= word && word <= 0xDBFF)
		{
			array[i] = func(_Utils_chr(string[i] + string[i+1]));
			i += 2;
			continue;
		}
		array[i] = func(_Utils_chr(string[i]));
		i++;
	}
	return array.join('');
});

var _String_filter = F2(function(isGood, str)
{
	var arr = [];
	var len = str.length;
	var i = 0;
	while (i < len)
	{
		var char = str[i];
		var word = str.charCodeAt(i);
		i++;
		if (0xD800 <= word && word <= 0xDBFF)
		{
			char += str[i];
			i++;
		}

		if (isGood(_Utils_chr(char)))
		{
			arr.push(char);
		}
	}
	return arr.join('');
});

function _String_reverse(str)
{
	var len = str.length;
	var arr = new Array(len);
	var i = 0;
	while (i < len)
	{
		var word = str.charCodeAt(i);
		if (0xD800 <= word && word <= 0xDBFF)
		{
			arr[len - i] = str[i + 1];
			i++;
			arr[len - i] = str[i - 1];
			i++;
		}
		else
		{
			arr[len - i] = str[i];
			i++;
		}
	}
	return arr.join('');
}

var _String_foldl = F3(function(func, state, string)
{
	var len = string.length;
	var i = 0;
	while (i < len)
	{
		var char = string[i];
		var word = string.charCodeAt(i);
		i++;
		if (0xD800 <= word && word <= 0xDBFF)
		{
			char += string[i];
			i++;
		}
		state = A2(func, _Utils_chr(char), state);
	}
	return state;
});

var _String_foldr = F3(function(func, state, string)
{
	var i = string.length;
	while (i--)
	{
		var char = string[i];
		var word = string.charCodeAt(i);
		if (0xDC00 <= word && word <= 0xDFFF)
		{
			i--;
			char = string[i] + char;
		}
		state = A2(func, _Utils_chr(char), state);
	}
	return state;
});

var _String_split = F2(function(sep, str)
{
	return str.split(sep);
});

var _String_join = F2(function(sep, strs)
{
	return strs.join(sep);
});

var _String_slice = F3(function(start, end, str) {
	return str.slice(start, end);
});

function _String_trim(str)
{
	return str.trim();
}

function _String_trimLeft(str)
{
	return str.replace(/^\s+/, '');
}

function _String_trimRight(str)
{
	return str.replace(/\s+$/, '');
}

function _String_words(str)
{
	return _List_fromArray(str.trim().split(/\s+/g));
}

function _String_lines(str)
{
	return _List_fromArray(str.split(/\r\n|\r|\n/g));
}

function _String_toUpper(str)
{
	return str.toUpperCase();
}

function _String_toLower(str)
{
	return str.toLowerCase();
}

var _String_any = F2(function(isGood, string)
{
	var i = string.length;
	while (i--)
	{
		var char = string[i];
		var word = string.charCodeAt(i);
		if (0xDC00 <= word && word <= 0xDFFF)
		{
			i--;
			char = string[i] + char;
		}
		if (isGood(_Utils_chr(char)))
		{
			return true;
		}
	}
	return false;
});

var _String_all = F2(function(isGood, string)
{
	var i = string.length;
	while (i--)
	{
		var char = string[i];
		var word = string.charCodeAt(i);
		if (0xDC00 <= word && word <= 0xDFFF)
		{
			i--;
			char = string[i] + char;
		}
		if (!isGood(_Utils_chr(char)))
		{
			return false;
		}
	}
	return true;
});

var _String_contains = F2(function(sub, str)
{
	return str.indexOf(sub) > -1;
});

var _String_startsWith = F2(function(sub, str)
{
	return str.indexOf(sub) === 0;
});

var _String_endsWith = F2(function(sub, str)
{
	return str.length >= sub.length &&
		str.lastIndexOf(sub) === str.length - sub.length;
});

var _String_indexes = F2(function(sub, str)
{
	var subLen = sub.length;

	if (subLen < 1)
	{
		return _List_Nil;
	}

	var i = 0;
	var is = [];

	while ((i = str.indexOf(sub, i)) > -1)
	{
		is.push(i);
		i = i + subLen;
	}

	return _List_fromArray(is);
});


// TO STRING

function _String_fromNumber(number)
{
	return number + '';
}


// INT CONVERSIONS

function _String_toInt(str)
{
	var total = 0;
	var code0 = str.charCodeAt(0);
	var start = code0 == 0x2B /* + */ || code0 == 0x2D /* - */ ? 1 : 0;

	for (var i = start; i < str.length; ++i)
	{
		var code = str.charCodeAt(i);
		if (code < 0x30 || 0x39 < code)
		{
			return $elm$core$Maybe$Nothing;
		}
		total = 10 * total + code - 0x30;
	}

	return i == start
		? $elm$core$Maybe$Nothing
		: $elm$core$Maybe$Just(code0 == 0x2D ? -total : total);
}


// FLOAT CONVERSIONS

function _String_toFloat(s)
{
	// check if it is a hex, octal, or binary number
	if (s.length === 0 || /[\sxbo]/.test(s))
	{
		return $elm$core$Maybe$Nothing;
	}
	var n = +s;
	// faster isNaN check
	return n === n ? $elm$core$Maybe$Just(n) : $elm$core$Maybe$Nothing;
}

function _String_fromList(chars)
{
	return _List_toArray(chars).join('');
}




function _Char_toCode(char)
{
	var code = char.charCodeAt(0);
	if (0xD800 <= code && code <= 0xDBFF)
	{
		return (code - 0xD800) * 0x400 + char.charCodeAt(1) - 0xDC00 + 0x10000
	}
	return code;
}

function _Char_fromCode(code)
{
	return _Utils_chr(
		(code < 0 || 0x10FFFF < code)
			? '\uFFFD'
			:
		(code <= 0xFFFF)
			? String.fromCharCode(code)
			:
		(code -= 0x10000,
			String.fromCharCode(Math.floor(code / 0x400) + 0xD800, code % 0x400 + 0xDC00)
		)
	);
}

function _Char_toUpper(char)
{
	return _Utils_chr(char.toUpperCase());
}

function _Char_toLower(char)
{
	return _Utils_chr(char.toLowerCase());
}

function _Char_toLocaleUpper(char)
{
	return _Utils_chr(char.toLocaleUpperCase());
}

function _Char_toLocaleLower(char)
{
	return _Utils_chr(char.toLocaleLowerCase());
}



/**/
function _Json_errorToString(error)
{
	return $elm$json$Json$Decode$errorToString(error);
}
//*/


// CORE DECODERS

function _Json_succeed(msg)
{
	return {
		$: 0,
		a: msg
	};
}

function _Json_fail(msg)
{
	return {
		$: 1,
		a: msg
	};
}

function _Json_decodePrim(decoder)
{
	return { $: 2, b: decoder };
}

var _Json_decodeInt = _Json_decodePrim(function(value) {
	return (typeof value !== 'number')
		? _Json_expecting('an INT', value)
		:
	(-2147483647 < value && value < 2147483647 && (value | 0) === value)
		? $elm$core$Result$Ok(value)
		:
	(isFinite(value) && !(value % 1))
		? $elm$core$Result$Ok(value)
		: _Json_expecting('an INT', value);
});

var _Json_decodeBool = _Json_decodePrim(function(value) {
	return (typeof value === 'boolean')
		? $elm$core$Result$Ok(value)
		: _Json_expecting('a BOOL', value);
});

var _Json_decodeFloat = _Json_decodePrim(function(value) {
	return (typeof value === 'number')
		? $elm$core$Result$Ok(value)
		: _Json_expecting('a FLOAT', value);
});

var _Json_decodeValue = _Json_decodePrim(function(value) {
	return $elm$core$Result$Ok(_Json_wrap(value));
});

var _Json_decodeString = _Json_decodePrim(function(value) {
	return (typeof value === 'string')
		? $elm$core$Result$Ok(value)
		: (value instanceof String)
			? $elm$core$Result$Ok(value + '')
			: _Json_expecting('a STRING', value);
});

function _Json_decodeList(decoder) { return { $: 3, b: decoder }; }
function _Json_decodeArray(decoder) { return { $: 4, b: decoder }; }

function _Json_decodeNull(value) { return { $: 5, c: value }; }

var _Json_decodeField = F2(function(field, decoder)
{
	return {
		$: 6,
		d: field,
		b: decoder
	};
});

var _Json_decodeIndex = F2(function(index, decoder)
{
	return {
		$: 7,
		e: index,
		b: decoder
	};
});

function _Json_decodeKeyValuePairs(decoder)
{
	return {
		$: 8,
		b: decoder
	};
}

function _Json_mapMany(f, decoders)
{
	return {
		$: 9,
		f: f,
		g: decoders
	};
}

var _Json_andThen = F2(function(callback, decoder)
{
	return {
		$: 10,
		b: decoder,
		h: callback
	};
});

function _Json_oneOf(decoders)
{
	return {
		$: 11,
		g: decoders
	};
}


// DECODING OBJECTS

var _Json_map1 = F2(function(f, d1)
{
	return _Json_mapMany(f, [d1]);
});

var _Json_map2 = F3(function(f, d1, d2)
{
	return _Json_mapMany(f, [d1, d2]);
});

var _Json_map3 = F4(function(f, d1, d2, d3)
{
	return _Json_mapMany(f, [d1, d2, d3]);
});

var _Json_map4 = F5(function(f, d1, d2, d3, d4)
{
	return _Json_mapMany(f, [d1, d2, d3, d4]);
});

var _Json_map5 = F6(function(f, d1, d2, d3, d4, d5)
{
	return _Json_mapMany(f, [d1, d2, d3, d4, d5]);
});

var _Json_map6 = F7(function(f, d1, d2, d3, d4, d5, d6)
{
	return _Json_mapMany(f, [d1, d2, d3, d4, d5, d6]);
});

var _Json_map7 = F8(function(f, d1, d2, d3, d4, d5, d6, d7)
{
	return _Json_mapMany(f, [d1, d2, d3, d4, d5, d6, d7]);
});

var _Json_map8 = F9(function(f, d1, d2, d3, d4, d5, d6, d7, d8)
{
	return _Json_mapMany(f, [d1, d2, d3, d4, d5, d6, d7, d8]);
});


// DECODE

var _Json_runOnString = F2(function(decoder, string)
{
	try
	{
		var value = JSON.parse(string);
		return _Json_runHelp(decoder, value);
	}
	catch (e)
	{
		return $elm$core$Result$Err(A2($elm$json$Json$Decode$Failure, 'This is not valid JSON! ' + e.message, _Json_wrap(string)));
	}
});

var _Json_run = F2(function(decoder, value)
{
	return _Json_runHelp(decoder, _Json_unwrap(value));
});

function _Json_runHelp(decoder, value)
{
	switch (decoder.$)
	{
		case 2:
			return decoder.b(value);

		case 5:
			return (value === null)
				? $elm$core$Result$Ok(decoder.c)
				: _Json_expecting('null', value);

		case 3:
			if (!_Json_isArray(value))
			{
				return _Json_expecting('a LIST', value);
			}
			return _Json_runArrayDecoder(decoder.b, value, _List_fromArray);

		case 4:
			if (!_Json_isArray(value))
			{
				return _Json_expecting('an ARRAY', value);
			}
			return _Json_runArrayDecoder(decoder.b, value, _Json_toElmArray);

		case 6:
			var field = decoder.d;
			if (typeof value !== 'object' || value === null || !(field in value))
			{
				return _Json_expecting('an OBJECT with a field named `' + field + '`', value);
			}
			var result = _Json_runHelp(decoder.b, value[field]);
			return ($elm$core$Result$isOk(result)) ? result : $elm$core$Result$Err(A2($elm$json$Json$Decode$Field, field, result.a));

		case 7:
			var index = decoder.e;
			if (!_Json_isArray(value))
			{
				return _Json_expecting('an ARRAY', value);
			}
			if (index >= value.length)
			{
				return _Json_expecting('a LONGER array. Need index ' + index + ' but only see ' + value.length + ' entries', value);
			}
			var result = _Json_runHelp(decoder.b, value[index]);
			return ($elm$core$Result$isOk(result)) ? result : $elm$core$Result$Err(A2($elm$json$Json$Decode$Index, index, result.a));

		case 8:
			if (typeof value !== 'object' || value === null || _Json_isArray(value))
			{
				return _Json_expecting('an OBJECT', value);
			}

			var keyValuePairs = _List_Nil;
			// TODO test perf of Object.keys and switch when support is good enough
			for (var key in value)
			{
				if (Object.prototype.hasOwnProperty.call(value, key))
				{
					var result = _Json_runHelp(decoder.b, value[key]);
					if (!$elm$core$Result$isOk(result))
					{
						return $elm$core$Result$Err(A2($elm$json$Json$Decode$Field, key, result.a));
					}
					keyValuePairs = _List_Cons(_Utils_Tuple2(key, result.a), keyValuePairs);
				}
			}
			return $elm$core$Result$Ok($elm$core$List$reverse(keyValuePairs));

		case 9:
			var answer = decoder.f;
			var decoders = decoder.g;
			for (var i = 0; i < decoders.length; i++)
			{
				var result = _Json_runHelp(decoders[i], value);
				if (!$elm$core$Result$isOk(result))
				{
					return result;
				}
				answer = answer(result.a);
			}
			return $elm$core$Result$Ok(answer);

		case 10:
			var result = _Json_runHelp(decoder.b, value);
			return (!$elm$core$Result$isOk(result))
				? result
				: _Json_runHelp(decoder.h(result.a), value);

		case 11:
			var errors = _List_Nil;
			for (var temp = decoder.g; temp.b; temp = temp.b) // WHILE_CONS
			{
				var result = _Json_runHelp(temp.a, value);
				if ($elm$core$Result$isOk(result))
				{
					return result;
				}
				errors = _List_Cons(result.a, errors);
			}
			return $elm$core$Result$Err($elm$json$Json$Decode$OneOf($elm$core$List$reverse(errors)));

		case 1:
			return $elm$core$Result$Err(A2($elm$json$Json$Decode$Failure, decoder.a, _Json_wrap(value)));

		case 0:
			return $elm$core$Result$Ok(decoder.a);
	}
}

function _Json_runArrayDecoder(decoder, value, toElmValue)
{
	var len = value.length;
	var array = new Array(len);
	for (var i = 0; i < len; i++)
	{
		var result = _Json_runHelp(decoder, value[i]);
		if (!$elm$core$Result$isOk(result))
		{
			return $elm$core$Result$Err(A2($elm$json$Json$Decode$Index, i, result.a));
		}
		array[i] = result.a;
	}
	return $elm$core$Result$Ok(toElmValue(array));
}

function _Json_isArray(value)
{
	return Array.isArray(value) || (typeof FileList !== 'undefined' && value instanceof FileList);
}

function _Json_toElmArray(array)
{
	return A2($elm$core$Array$initialize, array.length, function(i) { return array[i]; });
}

function _Json_expecting(type, value)
{
	return $elm$core$Result$Err(A2($elm$json$Json$Decode$Failure, 'Expecting ' + type, _Json_wrap(value)));
}


// EQUALITY

function _Json_equality(x, y)
{
	if (x === y)
	{
		return true;
	}

	if (x.$ !== y.$)
	{
		return false;
	}

	switch (x.$)
	{
		case 0:
		case 1:
			return x.a === y.a;

		case 2:
			return x.b === y.b;

		case 5:
			return x.c === y.c;

		case 3:
		case 4:
		case 8:
			return _Json_equality(x.b, y.b);

		case 6:
			return x.d === y.d && _Json_equality(x.b, y.b);

		case 7:
			return x.e === y.e && _Json_equality(x.b, y.b);

		case 9:
			return x.f === y.f && _Json_listEquality(x.g, y.g);

		case 10:
			return x.h === y.h && _Json_equality(x.b, y.b);

		case 11:
			return _Json_listEquality(x.g, y.g);
	}
}

function _Json_listEquality(aDecoders, bDecoders)
{
	var len = aDecoders.length;
	if (len !== bDecoders.length)
	{
		return false;
	}
	for (var i = 0; i < len; i++)
	{
		if (!_Json_equality(aDecoders[i], bDecoders[i]))
		{
			return false;
		}
	}
	return true;
}


// ENCODE

var _Json_encode = F2(function(indentLevel, value)
{
	return JSON.stringify(_Json_unwrap(value), null, indentLevel) + '';
});

function _Json_wrap(value) { return { $: 0, a: value }; }
function _Json_unwrap(value) { return value.a; }

function _Json_wrap_UNUSED(value) { return value; }
function _Json_unwrap_UNUSED(value) { return value; }

function _Json_emptyArray() { return []; }
function _Json_emptyObject() { return {}; }

var _Json_addField = F3(function(key, value, object)
{
	var unwrapped = _Json_unwrap(value);
	if (!(key === 'toJSON' && typeof unwrapped === 'function'))
	{
		object[key] = unwrapped;
	}
	return object;
});

function _Json_addEntry(func)
{
	return F2(function(entry, array)
	{
		array.push(_Json_unwrap(func(entry)));
		return array;
	});
}

var _Json_encodeNull = _Json_wrap(null);



// TASKS

function _Scheduler_succeed(value)
{
	return {
		$: 0,
		a: value
	};
}

function _Scheduler_fail(error)
{
	return {
		$: 1,
		a: error
	};
}

function _Scheduler_binding(callback)
{
	return {
		$: 2,
		b: callback,
		c: null
	};
}

var _Scheduler_andThen = F2(function(callback, task)
{
	return {
		$: 3,
		b: callback,
		d: task
	};
});

var _Scheduler_onError = F2(function(callback, task)
{
	return {
		$: 4,
		b: callback,
		d: task
	};
});

function _Scheduler_receive(callback)
{
	return {
		$: 5,
		b: callback
	};
}


// PROCESSES

var _Scheduler_guid = 0;

function _Scheduler_rawSpawn(task)
{
	var proc = {
		$: 0,
		e: _Scheduler_guid++,
		f: task,
		g: null,
		h: []
	};

	_Scheduler_enqueue(proc);

	return proc;
}

function _Scheduler_spawn(task)
{
	return _Scheduler_binding(function(callback) {
		callback(_Scheduler_succeed(_Scheduler_rawSpawn(task)));
	});
}

function _Scheduler_rawSend(proc, msg)
{
	proc.h.push(msg);
	_Scheduler_enqueue(proc);
}

var _Scheduler_send = F2(function(proc, msg)
{
	return _Scheduler_binding(function(callback) {
		_Scheduler_rawSend(proc, msg);
		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
});

function _Scheduler_kill(proc)
{
	return _Scheduler_binding(function(callback) {
		var task = proc.f;
		if (task.$ === 2 && task.c)
		{
			task.c();
		}

		proc.f = null;

		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
}


/* STEP PROCESSES

type alias Process =
  { $ : tag
  , id : unique_id
  , root : Task
  , stack : null | { $: SUCCEED | FAIL, a: callback, b: stack }
  , mailbox : [msg]
  }

*/


var _Scheduler_working = false;
var _Scheduler_queue = [];


function _Scheduler_enqueue(proc)
{
	_Scheduler_queue.push(proc);
	if (_Scheduler_working)
	{
		return;
	}
	_Scheduler_working = true;
	while (proc = _Scheduler_queue.shift())
	{
		_Scheduler_step(proc);
	}
	_Scheduler_working = false;
}


function _Scheduler_step(proc)
{
	while (proc.f)
	{
		var rootTag = proc.f.$;
		if (rootTag === 0 || rootTag === 1)
		{
			while (proc.g && proc.g.$ !== rootTag)
			{
				proc.g = proc.g.i;
			}
			if (!proc.g)
			{
				return;
			}
			proc.f = proc.g.b(proc.f.a);
			proc.g = proc.g.i;
		}
		else if (rootTag === 2)
		{
			proc.f.c = proc.f.b(function(newRoot) {
				proc.f = newRoot;
				_Scheduler_enqueue(proc);
			});
			return;
		}
		else if (rootTag === 5)
		{
			if (proc.h.length === 0)
			{
				return;
			}
			proc.f = proc.f.b(proc.h.shift());
		}
		else // if (rootTag === 3 || rootTag === 4)
		{
			proc.g = {
				$: rootTag === 3 ? 0 : 1,
				b: proc.f.b,
				i: proc.g
			};
			proc.f = proc.f.d;
		}
	}
}



function _Process_sleep(time)
{
	return _Scheduler_binding(function(callback) {
		var id = setTimeout(function() {
			callback(_Scheduler_succeed(_Utils_Tuple0));
		}, time);

		return function() { clearTimeout(id); };
	});
}




// PROGRAMS


var _Platform_worker = F4(function(impl, flagDecoder, debugMetadata, args)
{
	return _Platform_initialize(
		flagDecoder,
		args,
		impl.init,
		impl.update,
		impl.subscriptions,
		function() { return function() {} }
	);
});



// INITIALIZE A PROGRAM


function _Platform_initialize(flagDecoder, args, init, update, subscriptions, stepperBuilder)
{
	var result = A2(_Json_run, flagDecoder, _Json_wrap(args ? args['flags'] : undefined));
	$elm$core$Result$isOk(result) || _Debug_crash(2 /**/, _Json_errorToString(result.a) /**/);
	var managers = {};
	var initPair = init(result.a);
	var model = initPair.a;
	var stepper = stepperBuilder(sendToApp, model);
	var ports = _Platform_setupEffects(managers, sendToApp);

	function sendToApp(msg, viewMetadata)
	{
		var pair = A2(update, msg, model);
		stepper(model = pair.a, viewMetadata);
		_Platform_enqueueEffects(managers, pair.b, subscriptions(model));
	}

	_Platform_enqueueEffects(managers, initPair.b, subscriptions(model));

	return ports ? { ports: ports } : {};
}



// TRACK PRELOADS
//
// This is used by code in elm/browser and elm/http
// to register any HTTP requests that are triggered by init.
//


var _Platform_preload;


function _Platform_registerPreload(url)
{
	_Platform_preload.add(url);
}



// EFFECT MANAGERS


var _Platform_effectManagers = {};


function _Platform_setupEffects(managers, sendToApp)
{
	var ports;

	// setup all necessary effect managers
	for (var key in _Platform_effectManagers)
	{
		var manager = _Platform_effectManagers[key];

		if (manager.a)
		{
			ports = ports || {};
			ports[key] = manager.a(key, sendToApp);
		}

		managers[key] = _Platform_instantiateManager(manager, sendToApp);
	}

	return ports;
}


function _Platform_createManager(init, onEffects, onSelfMsg, cmdMap, subMap)
{
	return {
		b: init,
		c: onEffects,
		d: onSelfMsg,
		e: cmdMap,
		f: subMap
	};
}


function _Platform_instantiateManager(info, sendToApp)
{
	var router = {
		g: sendToApp,
		h: undefined
	};

	var onEffects = info.c;
	var onSelfMsg = info.d;
	var cmdMap = info.e;
	var subMap = info.f;

	function loop(state)
	{
		return A2(_Scheduler_andThen, loop, _Scheduler_receive(function(msg)
		{
			var value = msg.a;

			if (msg.$ === 0)
			{
				return A3(onSelfMsg, router, value, state);
			}

			return cmdMap && subMap
				? A4(onEffects, router, value.i, value.j, state)
				: A3(onEffects, router, cmdMap ? value.i : value.j, state);
		}));
	}

	return router.h = _Scheduler_rawSpawn(A2(_Scheduler_andThen, loop, info.b));
}



// ROUTING


var _Platform_sendToApp = F2(function(router, msg)
{
	return _Scheduler_binding(function(callback)
	{
		router.g(msg);
		callback(_Scheduler_succeed(_Utils_Tuple0));
	});
});


var _Platform_sendToSelf = F2(function(router, msg)
{
	return A2(_Scheduler_send, router.h, {
		$: 0,
		a: msg
	});
});



// BAGS


function _Platform_leaf(home)
{
	return function(value)
	{
		return {
			$: 1,
			k: home,
			l: value
		};
	};
}


function _Platform_batch(list)
{
	return {
		$: 2,
		m: list
	};
}


var _Platform_map = F2(function(tagger, bag)
{
	return {
		$: 3,
		n: tagger,
		o: bag
	}
});



// PIPE BAGS INTO EFFECT MANAGERS
//
// Effects must be queued!
//
// Say your init contains a synchronous command, like Time.now or Time.here
//
//   - This will produce a batch of effects (FX_1)
//   - The synchronous task triggers the subsequent `update` call
//   - This will produce a batch of effects (FX_2)
//
// If we just start dispatching FX_2, subscriptions from FX_2 can be processed
// before subscriptions from FX_1. No good! Earlier versions of this code had
// this problem, leading to these reports:
//
//   https://github.com/elm/core/issues/980
//   https://github.com/elm/core/pull/981
//   https://github.com/elm/compiler/issues/1776
//
// The queue is necessary to avoid ordering issues for synchronous commands.


// Why use true/false here? Why not just check the length of the queue?
// The goal is to detect "are we currently dispatching effects?" If we
// are, we need to bail and let the ongoing while loop handle things.
//
// Now say the queue has 1 element. When we dequeue the final element,
// the queue will be empty, but we are still actively dispatching effects.
// So you could get queue jumping in a really tricky category of cases.
//
var _Platform_effectsQueue = [];
var _Platform_effectsActive = false;


function _Platform_enqueueEffects(managers, cmdBag, subBag)
{
	_Platform_effectsQueue.push({ p: managers, q: cmdBag, r: subBag });

	if (_Platform_effectsActive) return;

	_Platform_effectsActive = true;
	for (var fx; fx = _Platform_effectsQueue.shift(); )
	{
		_Platform_dispatchEffects(fx.p, fx.q, fx.r);
	}
	_Platform_effectsActive = false;
}


function _Platform_dispatchEffects(managers, cmdBag, subBag)
{
	var effectsDict = {};
	_Platform_gatherEffects(true, cmdBag, effectsDict, null);
	_Platform_gatherEffects(false, subBag, effectsDict, null);

	for (var home in managers)
	{
		_Scheduler_rawSend(managers[home], {
			$: 'fx',
			a: effectsDict[home] || { i: _List_Nil, j: _List_Nil }
		});
	}
}


function _Platform_gatherEffects(isCmd, bag, effectsDict, taggers)
{
	switch (bag.$)
	{
		case 1:
			var home = bag.k;
			var effect = _Platform_toEffect(isCmd, home, taggers, bag.l);
			effectsDict[home] = _Platform_insert(isCmd, effect, effectsDict[home]);
			return;

		case 2:
			for (var list = bag.m; list.b; list = list.b) // WHILE_CONS
			{
				_Platform_gatherEffects(isCmd, list.a, effectsDict, taggers);
			}
			return;

		case 3:
			_Platform_gatherEffects(isCmd, bag.o, effectsDict, {
				s: bag.n,
				t: taggers
			});
			return;
	}
}


function _Platform_toEffect(isCmd, home, taggers, value)
{
	function applyTaggers(x)
	{
		for (var temp = taggers; temp; temp = temp.t)
		{
			x = temp.s(x);
		}
		return x;
	}

	var map = isCmd
		? _Platform_effectManagers[home].e
		: _Platform_effectManagers[home].f;

	return A2(map, applyTaggers, value)
}


function _Platform_insert(isCmd, newEffect, effects)
{
	effects = effects || { i: _List_Nil, j: _List_Nil };

	isCmd
		? (effects.i = _List_Cons(newEffect, effects.i))
		: (effects.j = _List_Cons(newEffect, effects.j));

	return effects;
}



// PORTS


function _Platform_checkPortName(name)
{
	if (_Platform_effectManagers[name])
	{
		_Debug_crash(3, name)
	}
}



// OUTGOING PORTS


function _Platform_outgoingPort(name, converter)
{
	_Platform_checkPortName(name);
	_Platform_effectManagers[name] = {
		e: _Platform_outgoingPortMap,
		u: converter,
		a: _Platform_setupOutgoingPort
	};
	return _Platform_leaf(name);
}


var _Platform_outgoingPortMap = F2(function(tagger, value) { return value; });


function _Platform_setupOutgoingPort(name)
{
	var subs = [];
	var converter = _Platform_effectManagers[name].u;

	// CREATE MANAGER

	var init = _Process_sleep(0);

	_Platform_effectManagers[name].b = init;
	_Platform_effectManagers[name].c = F3(function(router, cmdList, state)
	{
		for ( ; cmdList.b; cmdList = cmdList.b) // WHILE_CONS
		{
			// grab a separate reference to subs in case unsubscribe is called
			var currentSubs = subs;
			var value = _Json_unwrap(converter(cmdList.a));
			for (var i = 0; i < currentSubs.length; i++)
			{
				currentSubs[i](value);
			}
		}
		return init;
	});

	// PUBLIC API

	function subscribe(callback)
	{
		subs.push(callback);
	}

	function unsubscribe(callback)
	{
		// copy subs into a new array in case unsubscribe is called within a
		// subscribed callback
		subs = subs.slice();
		var index = subs.indexOf(callback);
		if (index >= 0)
		{
			subs.splice(index, 1);
		}
	}

	return {
		subscribe: subscribe,
		unsubscribe: unsubscribe
	};
}



// INCOMING PORTS


function _Platform_incomingPort(name, converter)
{
	_Platform_checkPortName(name);
	_Platform_effectManagers[name] = {
		f: _Platform_incomingPortMap,
		u: converter,
		a: _Platform_setupIncomingPort
	};
	return _Platform_leaf(name);
}


var _Platform_incomingPortMap = F2(function(tagger, finalTagger)
{
	return function(value)
	{
		return tagger(finalTagger(value));
	};
});


function _Platform_setupIncomingPort(name, sendToApp)
{
	var subs = _List_Nil;
	var converter = _Platform_effectManagers[name].u;

	// CREATE MANAGER

	var init = _Scheduler_succeed(null);

	_Platform_effectManagers[name].b = init;
	_Platform_effectManagers[name].c = F3(function(router, subList, state)
	{
		subs = subList;
		return init;
	});

	// PUBLIC API

	function send(incomingValue)
	{
		var result = A2(_Json_run, converter, _Json_wrap(incomingValue));

		$elm$core$Result$isOk(result) || _Debug_crash(4, name, result.a);

		var value = result.a;
		for (var temp = subs; temp.b; temp = temp.b) // WHILE_CONS
		{
			sendToApp(temp.a(value));
		}
	}

	return { send: send };
}



// EXPORT ELM MODULES
//
// Have DEBUG and PROD versions so that we can (1) give nicer errors in
// debug mode and (2) not pay for the bits needed for that in prod mode.
//


function _Platform_export_UNUSED(exports)
{
	scope['Elm']
		? _Platform_mergeExportsProd(scope['Elm'], exports)
		: scope['Elm'] = exports;
}


function _Platform_mergeExportsProd(obj, exports)
{
	for (var name in exports)
	{
		(name in obj)
			? (name == 'init')
				? _Debug_crash(6)
				: _Platform_mergeExportsProd(obj[name], exports[name])
			: (obj[name] = exports[name]);
	}
}


function _Platform_export(exports)
{
	scope['Elm']
		? _Platform_mergeExportsDebug('Elm', scope['Elm'], exports)
		: scope['Elm'] = exports;
}


function _Platform_mergeExportsDebug(moduleName, obj, exports)
{
	for (var name in exports)
	{
		(name in obj)
			? (name == 'init')
				? _Debug_crash(6, moduleName)
				: _Platform_mergeExportsDebug(moduleName + '.' + name, obj[name], exports[name])
			: (obj[name] = exports[name]);
	}
}
var $elm$core$List$cons = _List_cons;
var $elm$core$Elm$JsArray$foldr = _JsArray_foldr;
var $elm$core$Array$foldr = F3(
	function (func, baseCase, _v0) {
		var tree = _v0.c;
		var tail = _v0.d;
		var helper = F2(
			function (node, acc) {
				if (node.$ === 'SubTree') {
					var subTree = node.a;
					return A3($elm$core$Elm$JsArray$foldr, helper, acc, subTree);
				} else {
					var values = node.a;
					return A3($elm$core$Elm$JsArray$foldr, func, acc, values);
				}
			});
		return A3(
			$elm$core$Elm$JsArray$foldr,
			helper,
			A3($elm$core$Elm$JsArray$foldr, func, baseCase, tail),
			tree);
	});
var $elm$core$Array$toList = function (array) {
	return A3($elm$core$Array$foldr, $elm$core$List$cons, _List_Nil, array);
};
var $elm$core$Dict$foldr = F3(
	function (func, acc, t) {
		foldr:
		while (true) {
			if (t.$ === 'RBEmpty_elm_builtin') {
				return acc;
			} else {
				var key = t.b;
				var value = t.c;
				var left = t.d;
				var right = t.e;
				var $temp$func = func,
					$temp$acc = A3(
					func,
					key,
					value,
					A3($elm$core$Dict$foldr, func, acc, right)),
					$temp$t = left;
				func = $temp$func;
				acc = $temp$acc;
				t = $temp$t;
				continue foldr;
			}
		}
	});
var $elm$core$Dict$toList = function (dict) {
	return A3(
		$elm$core$Dict$foldr,
		F3(
			function (key, value, list) {
				return A2(
					$elm$core$List$cons,
					_Utils_Tuple2(key, value),
					list);
			}),
		_List_Nil,
		dict);
};
var $elm$core$Dict$keys = function (dict) {
	return A3(
		$elm$core$Dict$foldr,
		F3(
			function (key, value, keyList) {
				return A2($elm$core$List$cons, key, keyList);
			}),
		_List_Nil,
		dict);
};
var $elm$core$Set$toList = function (_v0) {
	var dict = _v0.a;
	return $elm$core$Dict$keys(dict);
};
var $elm$core$Basics$EQ = {$: 'EQ'};
var $elm$core$Basics$GT = {$: 'GT'};
var $elm$core$Basics$LT = {$: 'LT'};
var $elm$core$Basics$False = {$: 'False'};
var $author$project$Domain$HostVerificationOnly = {$: 'HostVerificationOnly'};
var $elm$core$Maybe$Nothing = {$: 'Nothing'};
var $author$project$Domain$Uninitialized = {$: 'Uninitialized'};
var $author$project$Domain$initialQuantumLimit = 8;
var $author$project$Domain$schemaVersion = 3;
var $author$project$Domain$emptyModel = {
	activeItemId: $elm$core$Maybe$Nothing,
	completionPolicy: $author$project$Domain$HostVerificationOnly,
	items: _List_Nil,
	lastTransitionId: $elm$core$Maybe$Nothing,
	parent: $elm$core$Maybe$Nothing,
	quantum: {roundLimit: $author$project$Domain$initialQuantumLimit, roundsUsed: 0},
	revision: 0,
	schemaVersion: $author$project$Domain$schemaVersion,
	sessionId: '',
	status: $author$project$Domain$Uninitialized,
	suspended: false,
	taskId: '',
	terminalReason: $elm$core$Maybe$Nothing
};
var $elm$core$Result$Err = function (a) {
	return {$: 'Err', a: a};
};
var $elm$json$Json$Decode$Failure = F2(
	function (a, b) {
		return {$: 'Failure', a: a, b: b};
	});
var $elm$json$Json$Decode$Field = F2(
	function (a, b) {
		return {$: 'Field', a: a, b: b};
	});
var $elm$json$Json$Decode$Index = F2(
	function (a, b) {
		return {$: 'Index', a: a, b: b};
	});
var $elm$core$Result$Ok = function (a) {
	return {$: 'Ok', a: a};
};
var $elm$json$Json$Decode$OneOf = function (a) {
	return {$: 'OneOf', a: a};
};
var $elm$core$Basics$add = _Basics_add;
var $elm$core$Maybe$Just = function (a) {
	return {$: 'Just', a: a};
};
var $elm$core$String$all = _String_all;
var $elm$core$Basics$and = _Basics_and;
var $elm$core$Basics$append = _Utils_append;
var $elm$json$Json$Encode$encode = _Json_encode;
var $elm$core$String$fromInt = _String_fromNumber;
var $elm$core$String$join = F2(
	function (sep, chunks) {
		return A2(
			_String_join,
			sep,
			_List_toArray(chunks));
	});
var $elm$core$String$split = F2(
	function (sep, string) {
		return _List_fromArray(
			A2(_String_split, sep, string));
	});
var $elm$json$Json$Decode$indent = function (str) {
	return A2(
		$elm$core$String$join,
		'\u000A    ',
		A2($elm$core$String$split, '\u000A', str));
};
var $elm$core$List$foldl = F3(
	function (func, acc, list) {
		foldl:
		while (true) {
			if (!list.b) {
				return acc;
			} else {
				var x = list.a;
				var xs = list.b;
				var $temp$func = func,
					$temp$acc = A2(func, x, acc),
					$temp$list = xs;
				func = $temp$func;
				acc = $temp$acc;
				list = $temp$list;
				continue foldl;
			}
		}
	});
var $elm$core$List$length = function (xs) {
	return A3(
		$elm$core$List$foldl,
		F2(
			function (_v0, i) {
				return i + 1;
			}),
		0,
		xs);
};
var $elm$core$List$map2 = _List_map2;
var $elm$core$Basics$le = _Utils_le;
var $elm$core$Basics$sub = _Basics_sub;
var $elm$core$List$rangeHelp = F3(
	function (lo, hi, list) {
		rangeHelp:
		while (true) {
			if (_Utils_cmp(lo, hi) < 1) {
				var $temp$lo = lo,
					$temp$hi = hi - 1,
					$temp$list = A2($elm$core$List$cons, hi, list);
				lo = $temp$lo;
				hi = $temp$hi;
				list = $temp$list;
				continue rangeHelp;
			} else {
				return list;
			}
		}
	});
var $elm$core$List$range = F2(
	function (lo, hi) {
		return A3($elm$core$List$rangeHelp, lo, hi, _List_Nil);
	});
var $elm$core$List$indexedMap = F2(
	function (f, xs) {
		return A3(
			$elm$core$List$map2,
			f,
			A2(
				$elm$core$List$range,
				0,
				$elm$core$List$length(xs) - 1),
			xs);
	});
var $elm$core$Char$toCode = _Char_toCode;
var $elm$core$Char$isLower = function (_char) {
	var code = $elm$core$Char$toCode(_char);
	return (97 <= code) && (code <= 122);
};
var $elm$core$Char$isUpper = function (_char) {
	var code = $elm$core$Char$toCode(_char);
	return (code <= 90) && (65 <= code);
};
var $elm$core$Basics$or = _Basics_or;
var $elm$core$Char$isAlpha = function (_char) {
	return $elm$core$Char$isLower(_char) || $elm$core$Char$isUpper(_char);
};
var $elm$core$Char$isDigit = function (_char) {
	var code = $elm$core$Char$toCode(_char);
	return (code <= 57) && (48 <= code);
};
var $elm$core$Char$isAlphaNum = function (_char) {
	return $elm$core$Char$isLower(_char) || ($elm$core$Char$isUpper(_char) || $elm$core$Char$isDigit(_char));
};
var $elm$core$List$reverse = function (list) {
	return A3($elm$core$List$foldl, $elm$core$List$cons, _List_Nil, list);
};
var $elm$core$String$uncons = _String_uncons;
var $elm$json$Json$Decode$errorOneOf = F2(
	function (i, error) {
		return '\u000A\u000A(' + ($elm$core$String$fromInt(i + 1) + (') ' + $elm$json$Json$Decode$indent(
			$elm$json$Json$Decode$errorToString(error))));
	});
var $elm$json$Json$Decode$errorToString = function (error) {
	return A2($elm$json$Json$Decode$errorToStringHelp, error, _List_Nil);
};
var $elm$json$Json$Decode$errorToStringHelp = F2(
	function (error, context) {
		errorToStringHelp:
		while (true) {
			switch (error.$) {
				case 'Field':
					var f = error.a;
					var err = error.b;
					var isSimple = function () {
						var _v1 = $elm$core$String$uncons(f);
						if (_v1.$ === 'Nothing') {
							return false;
						} else {
							var _v2 = _v1.a;
							var _char = _v2.a;
							var rest = _v2.b;
							return $elm$core$Char$isAlpha(_char) && A2($elm$core$String$all, $elm$core$Char$isAlphaNum, rest);
						}
					}();
					var fieldName = isSimple ? ('.' + f) : ('[\u0027' + (f + '\u0027]'));
					var $temp$error = err,
						$temp$context = A2($elm$core$List$cons, fieldName, context);
					error = $temp$error;
					context = $temp$context;
					continue errorToStringHelp;
				case 'Index':
					var i = error.a;
					var err = error.b;
					var indexName = '[' + ($elm$core$String$fromInt(i) + ']');
					var $temp$error = err,
						$temp$context = A2($elm$core$List$cons, indexName, context);
					error = $temp$error;
					context = $temp$context;
					continue errorToStringHelp;
				case 'OneOf':
					var errors = error.a;
					if (!errors.b) {
						return 'Ran into a Json.Decode.oneOf with no possibilities' + function () {
							if (!context.b) {
								return '!';
							} else {
								return ' at json' + A2(
									$elm$core$String$join,
									'',
									$elm$core$List$reverse(context));
							}
						}();
					} else {
						if (!errors.b.b) {
							var err = errors.a;
							var $temp$error = err,
								$temp$context = context;
							error = $temp$error;
							context = $temp$context;
							continue errorToStringHelp;
						} else {
							var starter = function () {
								if (!context.b) {
									return 'Json.Decode.oneOf';
								} else {
									return 'The Json.Decode.oneOf at json' + A2(
										$elm$core$String$join,
										'',
										$elm$core$List$reverse(context));
								}
							}();
							var introduction = starter + (' failed in the following ' + ($elm$core$String$fromInt(
								$elm$core$List$length(errors)) + ' ways:'));
							return A2(
								$elm$core$String$join,
								'\u000A\u000A',
								A2(
									$elm$core$List$cons,
									introduction,
									A2($elm$core$List$indexedMap, $elm$json$Json$Decode$errorOneOf, errors)));
						}
					}
				default:
					var msg = error.a;
					var json = error.b;
					var introduction = function () {
						if (!context.b) {
							return 'Problem with the given value:\u000A\u000A';
						} else {
							return 'Problem with the value at json' + (A2(
								$elm$core$String$join,
								'',
								$elm$core$List$reverse(context)) + ':\u000A\u000A    ');
						}
					}();
					return introduction + ($elm$json$Json$Decode$indent(
						A2($elm$json$Json$Encode$encode, 4, json)) + ('\u000A\u000A' + msg));
			}
		}
	});
var $elm$core$Array$branchFactor = 32;
var $elm$core$Array$Array_elm_builtin = F4(
	function (a, b, c, d) {
		return {$: 'Array_elm_builtin', a: a, b: b, c: c, d: d};
	});
var $elm$core$Elm$JsArray$empty = _JsArray_empty;
var $elm$core$Basics$ceiling = _Basics_ceiling;
var $elm$core$Basics$fdiv = _Basics_fdiv;
var $elm$core$Basics$logBase = F2(
	function (base, number) {
		return _Basics_log(number) / _Basics_log(base);
	});
var $elm$core$Basics$toFloat = _Basics_toFloat;
var $elm$core$Array$shiftStep = $elm$core$Basics$ceiling(
	A2($elm$core$Basics$logBase, 2, $elm$core$Array$branchFactor));
var $elm$core$Array$empty = A4($elm$core$Array$Array_elm_builtin, 0, $elm$core$Array$shiftStep, $elm$core$Elm$JsArray$empty, $elm$core$Elm$JsArray$empty);
var $elm$core$Elm$JsArray$initialize = _JsArray_initialize;
var $elm$core$Array$Leaf = function (a) {
	return {$: 'Leaf', a: a};
};
var $elm$core$Basics$apL = F2(
	function (f, x) {
		return f(x);
	});
var $elm$core$Basics$apR = F2(
	function (x, f) {
		return f(x);
	});
var $elm$core$Basics$eq = _Utils_equal;
var $elm$core$Basics$floor = _Basics_floor;
var $elm$core$Elm$JsArray$length = _JsArray_length;
var $elm$core$Basics$gt = _Utils_gt;
var $elm$core$Basics$max = F2(
	function (x, y) {
		return (_Utils_cmp(x, y) > 0) ? x : y;
	});
var $elm$core$Basics$mul = _Basics_mul;
var $elm$core$Array$SubTree = function (a) {
	return {$: 'SubTree', a: a};
};
var $elm$core$Elm$JsArray$initializeFromList = _JsArray_initializeFromList;
var $elm$core$Array$compressNodes = F2(
	function (nodes, acc) {
		compressNodes:
		while (true) {
			var _v0 = A2($elm$core$Elm$JsArray$initializeFromList, $elm$core$Array$branchFactor, nodes);
			var node = _v0.a;
			var remainingNodes = _v0.b;
			var newAcc = A2(
				$elm$core$List$cons,
				$elm$core$Array$SubTree(node),
				acc);
			if (!remainingNodes.b) {
				return $elm$core$List$reverse(newAcc);
			} else {
				var $temp$nodes = remainingNodes,
					$temp$acc = newAcc;
				nodes = $temp$nodes;
				acc = $temp$acc;
				continue compressNodes;
			}
		}
	});
var $elm$core$Tuple$first = function (_v0) {
	var x = _v0.a;
	return x;
};
var $elm$core$Array$treeFromBuilder = F2(
	function (nodeList, nodeListSize) {
		treeFromBuilder:
		while (true) {
			var newNodeSize = $elm$core$Basics$ceiling(nodeListSize / $elm$core$Array$branchFactor);
			if (newNodeSize === 1) {
				return A2($elm$core$Elm$JsArray$initializeFromList, $elm$core$Array$branchFactor, nodeList).a;
			} else {
				var $temp$nodeList = A2($elm$core$Array$compressNodes, nodeList, _List_Nil),
					$temp$nodeListSize = newNodeSize;
				nodeList = $temp$nodeList;
				nodeListSize = $temp$nodeListSize;
				continue treeFromBuilder;
			}
		}
	});
var $elm$core$Array$builderToArray = F2(
	function (reverseNodeList, builder) {
		if (!builder.nodeListSize) {
			return A4(
				$elm$core$Array$Array_elm_builtin,
				$elm$core$Elm$JsArray$length(builder.tail),
				$elm$core$Array$shiftStep,
				$elm$core$Elm$JsArray$empty,
				builder.tail);
		} else {
			var treeLen = builder.nodeListSize * $elm$core$Array$branchFactor;
			var depth = $elm$core$Basics$floor(
				A2($elm$core$Basics$logBase, $elm$core$Array$branchFactor, treeLen - 1));
			var correctNodeList = reverseNodeList ? $elm$core$List$reverse(builder.nodeList) : builder.nodeList;
			var tree = A2($elm$core$Array$treeFromBuilder, correctNodeList, builder.nodeListSize);
			return A4(
				$elm$core$Array$Array_elm_builtin,
				$elm$core$Elm$JsArray$length(builder.tail) + treeLen,
				A2($elm$core$Basics$max, 5, depth * $elm$core$Array$shiftStep),
				tree,
				builder.tail);
		}
	});
var $elm$core$Basics$idiv = _Basics_idiv;
var $elm$core$Basics$lt = _Utils_lt;
var $elm$core$Array$initializeHelp = F5(
	function (fn, fromIndex, len, nodeList, tail) {
		initializeHelp:
		while (true) {
			if (fromIndex < 0) {
				return A2(
					$elm$core$Array$builderToArray,
					false,
					{nodeList: nodeList, nodeListSize: (len / $elm$core$Array$branchFactor) | 0, tail: tail});
			} else {
				var leaf = $elm$core$Array$Leaf(
					A3($elm$core$Elm$JsArray$initialize, $elm$core$Array$branchFactor, fromIndex, fn));
				var $temp$fn = fn,
					$temp$fromIndex = fromIndex - $elm$core$Array$branchFactor,
					$temp$len = len,
					$temp$nodeList = A2($elm$core$List$cons, leaf, nodeList),
					$temp$tail = tail;
				fn = $temp$fn;
				fromIndex = $temp$fromIndex;
				len = $temp$len;
				nodeList = $temp$nodeList;
				tail = $temp$tail;
				continue initializeHelp;
			}
		}
	});
var $elm$core$Basics$remainderBy = _Basics_remainderBy;
var $elm$core$Array$initialize = F2(
	function (len, fn) {
		if (len <= 0) {
			return $elm$core$Array$empty;
		} else {
			var tailLen = len % $elm$core$Array$branchFactor;
			var tail = A3($elm$core$Elm$JsArray$initialize, tailLen, len - tailLen, fn);
			var initialFromIndex = (len - tailLen) - $elm$core$Array$branchFactor;
			return A5($elm$core$Array$initializeHelp, fn, initialFromIndex, len, _List_Nil, tail);
		}
	});
var $elm$core$Basics$True = {$: 'True'};
var $elm$core$Result$isOk = function (result) {
	if (result.$ === 'Ok') {
		return true;
	} else {
		return false;
	}
};
var $elm$json$Json$Encode$object = function (pairs) {
	return _Json_wrap(
		A3(
			$elm$core$List$foldl,
			F2(
				function (_v0, obj) {
					var k = _v0.a;
					var v = _v0.b;
					return A3(_Json_addField, k, v, obj);
				}),
			_Json_emptyObject(_Utils_Tuple0),
			pairs));
};
var $elm$core$Basics$identity = function (x) {
	return x;
};
var $author$project$Main$outbound = _Platform_outgoingPort('outbound', $elm$core$Basics$identity);
var $elm$json$Json$Encode$string = _Json_wrap;
var $author$project$Main$init = function (_v0) {
	return _Utils_Tuple2(
		$author$project$Domain$emptyModel,
		$author$project$Main$outbound(
			$elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('ready'))
					]))));
};
var $author$project$Main$Step = function (a) {
	return {$: 'Step', a: a};
};
var $elm$json$Json$Decode$value = _Json_decodeValue;
var $author$project$Main$inbound = _Platform_incomingPort('inbound', $elm$json$Json$Decode$value);
var $author$project$Main$subscriptions = function (_v0) {
	return $author$project$Main$inbound($author$project$Main$Step);
};
var $author$project$Domain$RefuseTransition = function (a) {
	return {$: 'RefuseTransition', a: a};
};
var $author$project$Domain$AllowSemanticAttestation = {$: 'AllowSemanticAttestation'};
var $author$project$Domain$AttestationAccountRequired = function (a) {
	return {$: 'AttestationAccountRequired', a: a};
};
var $author$project$Domain$AttestationConditionMismatch = function (a) {
	return {$: 'AttestationConditionMismatch', a: a};
};
var $author$project$Domain$AttestationEvidenceUnresolved = function (a) {
	return {$: 'AttestationEvidenceUnresolved', a: a};
};
var $author$project$Domain$AttestationNotAuthorized = function (a) {
	return {$: 'AttestationNotAuthorized', a: a};
};
var $author$project$Domain$AttestationRequestMismatch = function (a) {
	return {$: 'AttestationRequestMismatch', a: a};
};
var $author$project$Domain$AttestationWithoutRequest = function (a) {
	return {$: 'AttestationWithoutRequest', a: a};
};
var $author$project$Domain$Attested = {$: 'Attested'};
var $author$project$Domain$AwaitingVerification = {$: 'AwaitingVerification'};
var $author$project$Domain$DuplicateAttestation = function (a) {
	return {$: 'DuplicateAttestation', a: a};
};
var $author$project$Domain$HostVerificationRequired = function (a) {
	return {$: 'HostVerificationRequired', a: a};
};
var $author$project$Domain$NoEffect = {$: 'NoEffect'};
var $author$project$Domain$SemanticAttestationAuthorized = {$: 'SemanticAttestationAuthorized'};
var $author$project$Domain$UnknownItem = function (a) {
	return {$: 'UnknownItem', a: a};
};
var $author$project$Domain$PersistSnapshot = F2(
	function (a, b) {
		return {$: 'PersistSnapshot', a: a, b: b};
	});
var $author$project$Domain$transitionIdFor = F3(
	function (sessionId, revision, opName) {
		return sessionId + (':' + ($elm$core$String$fromInt(revision) + (':' + opName)));
	});
var $author$project$Transition$advance = F2(
	function (opName, model) {
		var nextRevision = model.revision + 1;
		var transitionId = A3($author$project$Domain$transitionIdFor, model.sessionId, nextRevision, opName);
		var next = _Utils_update(
			model,
			{
				lastTransitionId: $elm$core$Maybe$Just(transitionId),
				revision: nextRevision
			});
		return _Utils_Tuple2(
			next,
			A2($author$project$Domain$PersistSnapshot, nextRevision, transitionId));
	});
var $elm$core$Result$andThen = F2(
	function (callback, result) {
		if (result.$ === 'Ok') {
			var value = result.a;
			return callback(value);
		} else {
			var msg = result.a;
			return $elm$core$Result$Err(msg);
		}
	});
var $elm$core$List$any = F2(
	function (isOkay, list) {
		any:
		while (true) {
			if (!list.b) {
				return false;
			} else {
				var x = list.a;
				var xs = list.b;
				if (isOkay(x)) {
					return true;
				} else {
					var $temp$isOkay = isOkay,
						$temp$list = xs;
					isOkay = $temp$isOkay;
					list = $temp$list;
					continue any;
				}
			}
		}
	});
var $elm$core$List$member = F2(
	function (x, xs) {
		return A2(
			$elm$core$List$any,
			function (a) {
				return _Utils_eq(a, x);
			},
			xs);
	});
var $author$project$Transition$appendUnique = F2(
	function (existing, incoming) {
		return A3(
			$elm$core$List$foldl,
			F2(
				function (value, acc) {
					return A2($elm$core$List$member, value, acc) ? acc : _Utils_ap(
						acc,
						_List_fromArray(
							[value]));
				}),
			existing,
			incoming);
	});
var $elm$core$List$foldrHelper = F4(
	function (fn, acc, ctr, ls) {
		if (!ls.b) {
			return acc;
		} else {
			var a = ls.a;
			var r1 = ls.b;
			if (!r1.b) {
				return A2(fn, a, acc);
			} else {
				var b = r1.a;
				var r2 = r1.b;
				if (!r2.b) {
					return A2(
						fn,
						a,
						A2(fn, b, acc));
				} else {
					var c = r2.a;
					var r3 = r2.b;
					if (!r3.b) {
						return A2(
							fn,
							a,
							A2(
								fn,
								b,
								A2(fn, c, acc)));
					} else {
						var d = r3.a;
						var r4 = r3.b;
						var res = (ctr > 500) ? A3(
							$elm$core$List$foldl,
							fn,
							acc,
							$elm$core$List$reverse(r4)) : A4($elm$core$List$foldrHelper, fn, acc, ctr + 1, r4);
						return A2(
							fn,
							a,
							A2(
								fn,
								b,
								A2(
									fn,
									c,
									A2(fn, d, res))));
					}
				}
			}
		}
	});
var $elm$core$List$foldr = F3(
	function (fn, acc, ls) {
		return A4($elm$core$List$foldrHelper, fn, acc, 0, ls);
	});
var $elm$core$List$filter = F2(
	function (isGood, list) {
		return A3(
			$elm$core$List$foldr,
			F2(
				function (x, xs) {
					return isGood(x) ? A2($elm$core$List$cons, x, xs) : xs;
				}),
			_List_Nil,
			list);
	});
var $elm$core$List$head = function (list) {
	if (list.b) {
		var x = list.a;
		var xs = list.b;
		return $elm$core$Maybe$Just(x);
	} else {
		return $elm$core$Maybe$Nothing;
	}
};
var $author$project$Domain$findItem = F2(
	function (itemId, model) {
		return $elm$core$List$head(
			A2(
				$elm$core$List$filter,
				function (item) {
					return _Utils_eq(item.itemId, itemId);
				},
				model.items));
	});
var $elm$core$List$isEmpty = function (xs) {
	if (!xs.b) {
		return true;
	} else {
		return false;
	}
};
var $elm$core$Result$map = F2(
	function (func, ra) {
		if (ra.$ === 'Ok') {
			var a = ra.a;
			return $elm$core$Result$Ok(
				func(a));
		} else {
			var e = ra.a;
			return $elm$core$Result$Err(e);
		}
	});
var $elm$core$Basics$neq = _Utils_notEqual;
var $elm$core$Basics$not = _Basics_not;
var $author$project$Domain$TerminalLedgerFrozen = function (a) {
	return {$: 'TerminalLedgerFrozen', a: a};
};
var $author$project$Domain$UninitializedLedger = {$: 'UninitializedLedger'};
var $author$project$Domain$terminalDispositionName = function (disposition) {
	switch (disposition.$) {
		case 'DispositionCancelled':
			return 'cancelled';
		case 'DispositionPartial':
			return 'partial';
		case 'DispositionScopeWithdrawn':
			return 'scope_withdrawn';
		default:
			return 'completed';
	}
};
var $author$project$Transition$requireActive = function (model) {
	var _v0 = model.status;
	switch (_v0.$) {
		case 'Uninitialized':
			return $elm$core$Result$Err($author$project$Domain$UninitializedLedger);
		case 'Terminal':
			var disposition = _v0.a;
			return $elm$core$Result$Err(
				$author$project$Domain$TerminalLedgerFrozen(
					$author$project$Domain$terminalDispositionName(disposition)));
		default:
			return $elm$core$Result$Ok(model);
	}
};
var $author$project$Domain$StaleRevision = F2(
	function (a, b) {
		return {$: 'StaleRevision', a: a, b: b};
	});
var $author$project$Transition$requireRevision = F2(
	function (expected, model) {
		return _Utils_eq(expected, model.revision) ? $elm$core$Result$Ok(model) : $elm$core$Result$Err(
			A2($author$project$Domain$StaleRevision, expected, model.revision));
	});
var $elm$core$String$trim = _String_trim;
var $elm$core$List$map = F2(
	function (f, xs) {
		return A3(
			$elm$core$List$foldr,
			F2(
				function (x, acc) {
					return A2(
						$elm$core$List$cons,
						f(x),
						acc);
				}),
			_List_Nil,
			xs);
	});
var $author$project$Transition$updateItem = F3(
	function (itemId, transform, model) {
		return _Utils_update(
			model,
			{
				items: A2(
					$elm$core$List$map,
					function (item) {
						return _Utils_eq(item.itemId, itemId) ? transform(item) : item;
					},
					model.items)
			});
	});
var $author$project$Transition$attestCompletion = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					if (!_Utils_eq(m.completionPolicy, $author$project$Domain$SemanticAttestationAuthorized)) {
						return $elm$core$Result$Err(
							$author$project$Domain$AttestationNotAuthorized(payload.itemId));
					} else {
						if (!_Utils_eq(item.assuranceRequirement, $author$project$Domain$AllowSemanticAttestation)) {
							return $elm$core$Result$Err(
								$author$project$Domain$HostVerificationRequired(payload.itemId));
						} else {
							if (!_Utils_eq(item.state, $author$project$Domain$AwaitingVerification)) {
								return $elm$core$Result$Err(
									$author$project$Domain$AttestationWithoutRequest(payload.itemId));
							} else {
								if (!_Utils_eq(payload.conditionId, item.conditionId)) {
									return $elm$core$Result$Err(
										$author$project$Domain$AttestationConditionMismatch(payload.itemId));
								} else {
									if (!$elm$core$List$isEmpty(payload.evidence.unresolved)) {
										return $elm$core$Result$Err(
											$author$project$Domain$AttestationEvidenceUnresolved(payload.itemId));
									} else {
										if ($elm$core$List$isEmpty(
											A2(
												$elm$core$List$filter,
												function (ref) {
													return $elm$core$String$trim(ref) !== '';
												},
												payload.evidence.resolved))) {
											return $elm$core$Result$Err(
												$author$project$Domain$AttestationEvidenceUnresolved(payload.itemId));
										} else {
											if ($elm$core$String$trim(payload.account) === '') {
												return $elm$core$Result$Err(
													$author$project$Domain$AttestationAccountRequired(payload.itemId));
											} else {
												if (A2(
													$elm$core$List$any,
													function (attestation) {
														return _Utils_eq(attestation.attestationId, payload.attestationId);
													},
													item.attestations)) {
													return $elm$core$Result$Err(
														$author$project$Domain$DuplicateAttestation(payload.attestationId));
												} else {
													var _v1 = item.pendingRequestRevision;
													if (_v1.$ === 'Nothing') {
														return $elm$core$Result$Err(
															$author$project$Domain$AttestationWithoutRequest(payload.itemId));
													} else {
														var requested = _v1.a;
														if (!_Utils_eq(payload.requestRevision, requested)) {
															return $elm$core$Result$Err(
																$author$project$Domain$AttestationRequestMismatch(payload.itemId));
														} else {
															var attestation = {account: payload.account, attestationId: payload.attestationId, conditionId: payload.conditionId, evidenceRefs: payload.evidence.resolved, itemId: payload.itemId, limitations: payload.limitations, requestRevision: payload.requestRevision, revision: m.revision + 1};
															return A2(
																$elm$core$Result$map,
																function (_v2) {
																	var next = _v2.a;
																	return A2($author$project$Transition$advance, 'attest_completion', next);
																},
																$elm$core$Result$Ok(
																	_Utils_Tuple2(
																		A3(
																			$author$project$Transition$updateItem,
																			payload.itemId,
																			function (target) {
																				return _Utils_update(
																					target,
																					{
																						attestations: _Utils_ap(
																							target.attestations,
																							_List_fromArray(
																								[attestation])),
																						evidenceRefs: A2($author$project$Transition$appendUnique, target.evidenceRefs, payload.evidence.resolved),
																						pendingRequestRevision: $elm$core$Maybe$Nothing,
																						state: $author$project$Domain$Attested,
																						updatedRevision: m.revision + 1
																					});
																			},
																			m),
																		$author$project$Domain$NoEffect)));
														}
													}
												}
											}
										}
									}
								}
							}
						}
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Domain$Blocked = {$: 'Blocked'};
var $author$project$Domain$ItemNotEligible = function (a) {
	return {$: 'ItemNotEligible', a: a};
};
var $author$project$Domain$UnresolvedBlockers = function (a) {
	return {$: 'UnresolvedBlockers', a: a};
};
var $author$project$Transition$clearActive = F2(
	function (itemId, model) {
		var _v0 = model.activeItemId;
		if (_v0.$ === 'Just') {
			var active = _v0.a;
			return _Utils_eq(active, itemId) ? _Utils_update(
				model,
				{activeItemId: $elm$core$Maybe$Nothing}) : model;
		} else {
			return model;
		}
	});
var $author$project$Domain$Verified = {$: 'Verified'};
var $author$project$Domain$Withdrawn = {$: 'Withdrawn'};
var $author$project$Domain$hasTerminalDisposition = function (state) {
	return _Utils_eq(state, $author$project$Domain$Verified) || (_Utils_eq(state, $author$project$Domain$Attested) || _Utils_eq(state, $author$project$Domain$Withdrawn));
};
var $author$project$Transition$isDisposed = function (state) {
	return $author$project$Domain$hasTerminalDisposition(state);
};
var $author$project$Transition$blockItem = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					return $elm$core$List$isEmpty(payload.blockers) ? $elm$core$Result$Err(
						$author$project$Domain$UnresolvedBlockers(payload.itemId)) : ($author$project$Transition$isDisposed(item.state) ? $elm$core$Result$Err(
						$author$project$Domain$ItemNotEligible(payload.itemId)) : A2(
						$elm$core$Result$map,
						function (_v1) {
							var next = _v1.a;
							return A2($author$project$Transition$advance, 'block_item', next);
						},
						$elm$core$Result$Ok(
							_Utils_Tuple2(
								A3(
									$author$project$Transition$updateItem,
									payload.itemId,
									function (target) {
										return _Utils_update(
											target,
											{
												blockers: A2($author$project$Transition$appendUnique, target.blockers, payload.blockers),
												state: $author$project$Domain$Blocked,
												updatedRevision: m.revision + 1
											});
									},
									A2($author$project$Transition$clearActive, payload.itemId, m)),
								$author$project$Domain$NoEffect))));
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Domain$BreakdownTooLarge = function (a) {
	return {$: 'BreakdownTooLarge', a: a};
};
var $author$project$Domain$Decomposed = {$: 'Decomposed'};
var $author$project$Domain$ImplicitScopeExpansion = function (a) {
	return {$: 'ImplicitScopeExpansion', a: a};
};
var $author$project$Domain$InProgress = {$: 'InProgress'};
var $author$project$Domain$Pending = {$: 'Pending'};
var $author$project$Domain$conditionIdFor = function (condition) {
	if (condition.$ === 'Just') {
		var text = condition.a;
		return 'cond:' + $elm$core$String$trim(text);
	} else {
		return 'cond:none';
	}
};
var $author$project$Transition$buildItem = F2(
	function (revision, spec) {
		return {
			assuranceRequirement: spec.assuranceRequirement,
			attestations: _List_Nil,
			blockers: _List_Nil,
			chargedRoundIds: _List_Nil,
			checkpoint: $elm$core$Maybe$Nothing,
			childItemIds: _List_Nil,
			conditionId: $author$project$Domain$conditionIdFor(spec.verificationCondition),
			createdRevision: revision,
			dependencies: spec.dependencies,
			evidenceRefs: _List_Nil,
			itemId: spec.itemId,
			nextAction: spec.nextAction,
			parentItemId: spec.parentItemId,
			pendingRequestRevision: $elm$core$Maybe$Nothing,
			receipts: _List_Nil,
			state: $author$project$Domain$Pending,
			title: spec.title,
			updatedRevision: revision,
			verificationCondition: spec.verificationCondition,
			withdrawalReason: $elm$core$Maybe$Nothing,
			yieldCount: 0
		};
	});
var $author$project$Transition$buildChild = F3(
	function (revision, parentItemId, spec) {
		var item = A2($author$project$Transition$buildItem, revision, spec);
		return _Utils_update(
			item,
			{
				parentItemId: $elm$core$Maybe$Just(parentItemId)
			});
	});
var $author$project$Domain$descendantIds = F2(
	function (itemId, model) {
		var childrenOf = function (next) {
			var _v1 = A2($author$project$Domain$findItem, next, model);
			if (_v1.$ === 'Just') {
				var item = _v1.a;
				return item.childItemIds;
			} else {
				return _List_Nil;
			}
		};
		var step = F2(
			function (acc, frontier) {
				step:
				while (true) {
					if (!frontier.b) {
						return acc;
					} else {
						var next = frontier.a;
						var rest = frontier.b;
						if (A2($elm$core$List$member, next, acc)) {
							var $temp$acc = acc,
								$temp$frontier = rest;
							acc = $temp$acc;
							frontier = $temp$frontier;
							continue step;
						} else {
							var $temp$acc = _Utils_ap(
								acc,
								_List_fromArray(
									[next])),
								$temp$frontier = _Utils_ap(
								rest,
								A2(
									$elm$core$List$filter,
									function (childId) {
										return !A2($elm$core$List$member, childId, acc);
									},
									childrenOf(next)));
							acc = $temp$acc;
							frontier = $temp$frontier;
							continue step;
						}
					}
				}
			});
		return A2(
			step,
			_List_Nil,
			childrenOf(itemId));
	});
var $author$project$Transition$RefusedBlocked = {$: 'RefusedBlocked'};
var $author$project$Transition$RefusedClosedState = {$: 'RefusedClosedState'};
var $author$project$Transition$RefusedDependency = {$: 'RefusedDependency'};
var $author$project$Transition$RefusedSuspended = {$: 'RefusedSuspended'};
var $author$project$Transition$isOpen = function (state) {
	return _Utils_eq(state, $author$project$Domain$Pending) || (_Utils_eq(state, $author$project$Domain$InProgress) || (_Utils_eq(state, $author$project$Domain$Blocked) || _Utils_eq(state, $author$project$Domain$AwaitingVerification)));
};
var $author$project$Domain$unresolvedDependencies = F2(
	function (model, dependencyIds) {
		return A2(
			$elm$core$List$filter,
			function (itemId) {
				var _v0 = A2($author$project$Domain$findItem, itemId, model);
				if (_v0.$ === 'Just') {
					var item = _v0.a;
					return !$author$project$Domain$hasTerminalDisposition(item.state);
				} else {
					return true;
				}
			},
			dependencyIds);
	});
var $author$project$Transition$eligibilityRefusal = F2(
	function (m, item) {
		return m.suspended ? $elm$core$Maybe$Just($author$project$Transition$RefusedSuspended) : ((!$author$project$Transition$isOpen(item.state)) ? $elm$core$Maybe$Just($author$project$Transition$RefusedClosedState) : ((_Utils_eq(item.state, $author$project$Domain$Blocked) && (!$elm$core$List$isEmpty(item.blockers))) ? $elm$core$Maybe$Just($author$project$Transition$RefusedBlocked) : ((!$elm$core$List$isEmpty(
			A2($author$project$Domain$unresolvedDependencies, m, item.dependencies))) ? $elm$core$Maybe$Just($author$project$Transition$RefusedDependency) : $elm$core$Maybe$Nothing)));
	});
var $author$project$Transition$isEligible = F2(
	function (m, item) {
		return _Utils_eq(
			A2($author$project$Transition$eligibilityRefusal, m, item),
			$elm$core$Maybe$Nothing);
	});
var $author$project$Domain$maxBreakdownFanout = 12;
var $author$project$Transition$releaseExecutionOwnership = F2(
	function (itemId, model) {
		var released = A2($author$project$Transition$clearActive, itemId, model);
		return _Utils_eq(released.activeItemId, model.activeItemId) ? model : _Utils_update(
			released,
			{
				quantum: {roundLimit: model.quantum.roundLimit, roundsUsed: 0}
			});
	});
var $author$project$Domain$DuplicateItemId = function (a) {
	return {$: 'DuplicateItemId', a: a};
};
var $author$project$Domain$CyclicDependency = function (a) {
	return {$: 'CyclicDependency', a: a};
};
var $author$project$Domain$reachableFrom = F2(
	function (model, roots) {
		var step = F2(
			function (acc, frontier) {
				step:
				while (true) {
					if (!frontier.b) {
						return acc;
					} else {
						var next = frontier.a;
						var rest = frontier.b;
						if (A2($elm$core$List$member, next, acc)) {
							var $temp$acc = acc,
								$temp$frontier = rest;
							acc = $temp$acc;
							frontier = $temp$frontier;
							continue step;
						} else {
							var children = function () {
								var _v1 = A2($author$project$Domain$findItem, next, model);
								if (_v1.$ === 'Just') {
									var item = _v1.a;
									return item.dependencies;
								} else {
									return _List_Nil;
								}
							}();
							var $temp$acc = _Utils_ap(
								acc,
								_List_fromArray(
									[next])),
								$temp$frontier = _Utils_ap(
								rest,
								A2(
									$elm$core$List$filter,
									function (dep) {
										return !A2($elm$core$List$member, dep, acc);
									},
									children));
							acc = $temp$acc;
							frontier = $temp$frontier;
							continue step;
						}
					}
				}
			});
		return A2(step, _List_Nil, roots);
	});
var $author$project$Transition$cycleViolation = F3(
	function (model, specs, spec) {
		var candidate = _Utils_update(
			model,
			{
				items: _Utils_ap(
					model.items,
					A2(
						$elm$core$List$map,
						$author$project$Transition$buildItem(0),
						specs))
			});
		return A2(
			$elm$core$List$member,
			spec.itemId,
			A2($author$project$Domain$reachableFrom, candidate, spec.dependencies)) ? $elm$core$Maybe$Just(
			$author$project$Domain$CyclicDependency(spec.itemId)) : $elm$core$Maybe$Nothing;
	});
var $author$project$Domain$SelfDependency = function (a) {
	return {$: 'SelfDependency', a: a};
};
var $elm$core$List$maybeCons = F3(
	function (f, mx, xs) {
		var _v0 = f(mx);
		if (_v0.$ === 'Just') {
			var x = _v0.a;
			return A2($elm$core$List$cons, x, xs);
		} else {
			return xs;
		}
	});
var $elm$core$List$filterMap = F2(
	function (f, xs) {
		return A3(
			$elm$core$List$foldr,
			$elm$core$List$maybeCons(f),
			_List_Nil,
			xs);
	});
var $author$project$Transition$dependencyViolation = F2(
	function (allIds, spec) {
		return $elm$core$List$head(
			A2(
				$elm$core$List$filterMap,
				function (dependency) {
					return _Utils_eq(dependency, spec.itemId) ? $elm$core$Maybe$Just(
						$author$project$Domain$SelfDependency(spec.itemId)) : (A2($elm$core$List$member, dependency, allIds) ? $elm$core$Maybe$Nothing : $elm$core$Maybe$Just(
						$author$project$Domain$UnknownItem(dependency)));
				},
				spec.dependencies));
	});
var $author$project$Transition$duplicatesSelf = function (ids) {
	var count = function (value) {
		return $elm$core$List$length(
			A2(
				$elm$core$List$filter,
				function (candidate) {
					return _Utils_eq(candidate, value);
				},
				ids));
	};
	return A2(
		$elm$core$List$filter,
		function (itemId) {
			return count(itemId) > 1;
		},
		ids);
};
var $author$project$Transition$validateSpecs = F2(
	function (model, specs) {
		var specIds = A2(
			$elm$core$List$map,
			function ($) {
				return $.itemId;
			},
			specs);
		var selfDupes = $author$project$Transition$duplicatesSelf(specIds);
		var existingIds = A2(
			$elm$core$List$map,
			function ($) {
				return $.itemId;
			},
			model.items);
		var duplicates = A2(
			$elm$core$List$filter,
			function (itemId) {
				return A2($elm$core$List$member, itemId, existingIds);
			},
			specIds);
		var cycleProblem = function () {
			var _v4 = A2(
				$elm$core$List$filterMap,
				$elm$core$Basics$identity,
				A2(
					$elm$core$List$map,
					A2($author$project$Transition$cycleViolation, model, specs),
					specs));
			if (_v4.b) {
				var first = _v4.a;
				return $elm$core$Maybe$Just(first);
			} else {
				return $elm$core$Maybe$Nothing;
			}
		}();
		var allIds = _Utils_ap(existingIds, specIds);
		var dependencyProblem = A2(
			$elm$core$List$filterMap,
			$author$project$Transition$dependencyViolation(allIds),
			specs);
		var _v0 = $elm$core$List$head(duplicates);
		if (_v0.$ === 'Just') {
			var duplicate = _v0.a;
			return $elm$core$Result$Err(
				$author$project$Domain$DuplicateItemId(duplicate));
		} else {
			var _v1 = $elm$core$List$head(selfDupes);
			if (_v1.$ === 'Just') {
				var duplicate = _v1.a;
				return $elm$core$Result$Err(
					$author$project$Domain$DuplicateItemId(duplicate));
			} else {
				var _v2 = $elm$core$List$head(dependencyProblem);
				if (_v2.$ === 'Just') {
					var problem = _v2.a;
					return $elm$core$Result$Err(problem);
				} else {
					if (cycleProblem.$ === 'Just') {
						var problem = cycleProblem.a;
						return $elm$core$Result$Err(problem);
					} else {
						return $elm$core$Result$Ok(_Utils_Tuple0);
					}
				}
			}
		}
	});
var $author$project$Transition$breakdown = F5(
	function (opName, parentItemId, specs, expectRevision, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				if (_Utils_cmp(
					$elm$core$List$length(specs),
					$author$project$Domain$maxBreakdownFanout) > 0) {
					return $elm$core$Result$Err(
						$author$project$Domain$BreakdownTooLarge(
							$elm$core$List$length(specs)));
				} else {
					var _v0 = A2($author$project$Domain$findItem, parentItemId, m);
					if (_v0.$ === 'Nothing') {
						return $elm$core$Result$Err(
							$author$project$Domain$UnknownItem(parentItemId));
					} else {
						var parent = _v0.a;
						return $author$project$Transition$isDisposed(parent.state) ? $elm$core$Result$Err(
							$author$project$Domain$ImplicitScopeExpansion(parentItemId)) : A2(
							$elm$core$Result$map,
							function (_v1) {
								var revision = m.revision + 1;
								var parentState = (parentItemId === 'root') ? $author$project$Domain$InProgress : $author$project$Domain$Decomposed;
								var childIds = A2(
									$elm$core$List$map,
									function ($) {
										return $.itemId;
									},
									specs);
								var withParent = A3(
									$author$project$Transition$updateItem,
									parentItemId,
									function (item) {
										return _Utils_update(
											item,
											{
												childItemIds: A2($author$project$Transition$appendUnique, item.childItemIds, childIds),
												state: parentState,
												updatedRevision: revision
											});
									},
									m);
								var withChildren = _Utils_update(
									withParent,
									{
										items: _Utils_ap(
											withParent.items,
											A2(
												$elm$core$List$map,
												A2($author$project$Transition$buildChild, revision, parentItemId),
												specs))
									});
								var descendants = A2($author$project$Domain$descendantIds, parentItemId, withChildren);
								var handoff = (!$elm$core$List$isEmpty(specs)) && (_Utils_eq(
									m.activeItemId,
									$elm$core$Maybe$Just(parentItemId)) && A2(
									$elm$core$List$any,
									function (childId) {
										var _v2 = A2($author$project$Domain$findItem, childId, withChildren);
										if (_v2.$ === 'Just') {
											var child = _v2.a;
											return A2($author$project$Transition$isEligible, withChildren, child);
										} else {
											return false;
										}
									},
									descendants));
								return A2(
									$author$project$Transition$advance,
									opName,
									handoff ? A2($author$project$Transition$releaseExecutionOwnership, parentItemId, withChildren) : withChildren);
							},
							A2($author$project$Transition$validateSpecs, m, specs));
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Domain$DispositionCancelled = function (a) {
	return {$: 'DispositionCancelled', a: a};
};
var $author$project$Domain$Terminal = function (a) {
	return {$: 'Terminal', a: a};
};
var $author$project$Transition$cancel = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$map,
			function (m) {
				return A2(
					$author$project$Transition$advance,
					'cancel',
					_Utils_update(
						m,
						{
							activeItemId: $elm$core$Maybe$Nothing,
							status: $author$project$Domain$Terminal(
								$author$project$Domain$DispositionCancelled(payload.reason)),
							suspended: false,
							terminalReason: $elm$core$Maybe$Just(payload.reason)
						}));
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Transition$checkpointItem = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					if ($author$project$Transition$isDisposed(item.state)) {
						return $elm$core$Result$Err(
							$author$project$Domain$ItemNotEligible(payload.itemId));
					} else {
						if ($elm$core$String$trim(payload.summary) === '') {
							return $elm$core$Result$Err(
								$author$project$Domain$ItemNotEligible(payload.itemId));
						} else {
							var checkpoint = {checkpointId: payload.checkpointId, evidenceRefs: payload.evidenceRefs, nextAction: payload.nextAction, revision: m.revision + 1, summary: payload.summary};
							return A2(
								$elm$core$Result$map,
								function (_v1) {
									var next = _v1.a;
									return A2($author$project$Transition$advance, 'checkpoint_item', next);
								},
								$elm$core$Result$Ok(
									_Utils_Tuple2(
										A3(
											$author$project$Transition$updateItem,
											payload.itemId,
											function (target) {
												return _Utils_update(
													target,
													{
														checkpoint: $elm$core$Maybe$Just(checkpoint),
														evidenceRefs: A2($author$project$Transition$appendUnique, target.evidenceRefs, payload.evidenceRefs),
														nextAction: payload.nextAction,
														updatedRevision: m.revision + 1
													});
											},
											m),
										$author$project$Domain$NoEffect)));
						}
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Domain$DuplicateReceipt = function (a) {
	return {$: 'DuplicateReceipt', a: a};
};
var $author$project$Domain$VerificationConditionMismatch = function (a) {
	return {$: 'VerificationConditionMismatch', a: a};
};
var $author$project$Domain$VerificationNotFromHost = function (a) {
	return {$: 'VerificationNotFromHost', a: a};
};
var $author$project$Domain$VerificationRequestMismatch = function (a) {
	return {$: 'VerificationRequestMismatch', a: a};
};
var $author$project$Domain$VerificationWithoutRequest = function (a) {
	return {$: 'VerificationWithoutRequest', a: a};
};
var $author$project$Domain$VerifiedByHostObservation = {$: 'VerifiedByHostObservation'};
var $author$project$Domain$verificationSourceName = function (source) {
	switch (source.$) {
		case 'VerifiedByHostObservation':
			return 'host_observation';
		case 'AssertedByModel':
			return 'model_assertion';
		case 'InferredFromCommandExit':
			return 'command_exit';
		default:
			return 'structure';
	}
};
var $author$project$Transition$consumeVerification = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					if (!_Utils_eq(payload.source, $author$project$Domain$VerifiedByHostObservation)) {
						return $elm$core$Result$Err(
							$author$project$Domain$VerificationNotFromHost(
								$author$project$Domain$verificationSourceName(payload.source)));
					} else {
						if (!_Utils_eq(item.state, $author$project$Domain$AwaitingVerification)) {
							return $elm$core$Result$Err(
								$author$project$Domain$VerificationWithoutRequest(payload.itemId));
						} else {
							if (!_Utils_eq(payload.conditionId, item.conditionId)) {
								return $elm$core$Result$Err(
									$author$project$Domain$VerificationConditionMismatch(payload.itemId));
							} else {
								if (A2(
									$elm$core$List$any,
									function (receipt) {
										return _Utils_eq(receipt.receiptId, payload.receiptId);
									},
									item.receipts)) {
									return $elm$core$Result$Err(
										$author$project$Domain$DuplicateReceipt(payload.receiptId));
								} else {
									var _v1 = item.pendingRequestRevision;
									if (_v1.$ === 'Nothing') {
										return $elm$core$Result$Err(
											$author$project$Domain$VerificationWithoutRequest(payload.itemId));
									} else {
										var requested = _v1.a;
										if (!_Utils_eq(payload.requestRevision, requested)) {
											return $elm$core$Result$Err(
												$author$project$Domain$VerificationRequestMismatch(payload.itemId));
										} else {
											var receipt = {conditionId: payload.conditionId, itemId: payload.itemId, receiptId: payload.receiptId, requestRevision: payload.requestRevision, revision: m.revision + 1, source: payload.source, verdict: payload.verdict};
											var nextState = function () {
												var _v3 = payload.verdict;
												switch (_v3.$) {
													case 'VerdictVerified':
														return $author$project$Domain$Verified;
													case 'VerdictUnverified':
														return $author$project$Domain$InProgress;
													default:
														return $author$project$Domain$AwaitingVerification;
												}
											}();
											return A2(
												$elm$core$Result$map,
												function (_v2) {
													var next = _v2.a;
													return A2($author$project$Transition$advance, 'consume_verification', next);
												},
												$elm$core$Result$Ok(
													_Utils_Tuple2(
														A3(
															$author$project$Transition$updateItem,
															payload.itemId,
															function (target) {
																return _Utils_update(
																	target,
																	{
																		pendingRequestRevision: _Utils_eq(nextState, $author$project$Domain$AwaitingVerification) ? target.pendingRequestRevision : $elm$core$Maybe$Nothing,
																		receipts: _Utils_ap(
																			target.receipts,
																			_List_fromArray(
																				[receipt])),
																		state: nextState,
																		updatedRevision: m.revision + 1
																	});
															},
															m),
														$author$project$Domain$NoEffect)));
										}
									}
								}
							}
						}
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Domain$AuthorizeParentCompletion = function (a) {
	return {$: 'AuthorizeParentCompletion', a: a};
};
var $author$project$Domain$BlockedItems = function (a) {
	return {$: 'BlockedItems', a: a};
};
var $author$project$Domain$DispositionCompleted = function (a) {
	return {$: 'DispositionCompleted', a: a};
};
var $author$project$Domain$HoldParentCompletion = F2(
	function (a, b) {
		return {$: 'HoldParentCompletion', a: a, b: b};
	});
var $author$project$Domain$ItemsAwaitingSemanticAttestation = function (a) {
	return {$: 'ItemsAwaitingSemanticAttestation', a: a};
};
var $author$project$Domain$ItemsAwaitingVerification = function (a) {
	return {$: 'ItemsAwaitingVerification', a: a};
};
var $author$project$Domain$ParentCompletionConditionUnverified = {$: 'ParentCompletionConditionUnverified'};
var $author$project$Domain$UnfinishedMandatoryItems = function (a) {
	return {$: 'UnfinishedMandatoryItems', a: a};
};
var $author$project$Domain$awaitingVerificationCount = function (model) {
	return $elm$core$List$length(
		A2(
			$elm$core$List$filter,
			function (item) {
				return _Utils_eq(item.state, $author$project$Domain$AwaitingVerification);
			},
			model.items));
};
var $author$project$Domain$blockedCount = function (model) {
	return $elm$core$List$length(
		A2(
			$elm$core$List$filter,
			function (item) {
				return _Utils_eq(item.state, $author$project$Domain$Blocked);
			},
			model.items));
};
var $author$project$Domain$isDispositioned = function (item) {
	return $author$project$Domain$hasTerminalDisposition(item.state);
};
var $author$project$Domain$canBeAttested = F2(
	function (model, item) {
		return _Utils_eq(model.completionPolicy, $author$project$Domain$SemanticAttestationAuthorized) && (_Utils_eq(item.assuranceRequirement, $author$project$Domain$AllowSemanticAttestation) && (!$author$project$Domain$isDispositioned(item)));
	});
var $author$project$Domain$isOutstanding = function (item) {
	return !$author$project$Domain$isDispositioned(item);
};
var $author$project$Domain$outstandingItems = function (model) {
	return A2($elm$core$List$filter, $author$project$Domain$isOutstanding, model.items);
};
var $author$project$Transition$evaluateCompletion = function (model) {
	return A2(
		$elm$core$Result$andThen,
		function (m) {
			var rootDisposed = function () {
				var _v1 = A2($author$project$Domain$findItem, 'root', m);
				if (_v1.$ === 'Just') {
					var root = _v1.a;
					return _Utils_eq(root.state, $author$project$Domain$Verified) || _Utils_eq(root.state, $author$project$Domain$Attested);
				} else {
					return false;
				}
			}();
			var remaining = $author$project$Domain$outstandingItems(m);
			var outstanding = $elm$core$List$length(
				$author$project$Domain$outstandingItems(m));
			var blocked = $author$project$Domain$blockedCount(m);
			var awaiting = $author$project$Domain$awaitingVerificationCount(m);
			var attestable = $elm$core$List$length(
				A2(
					$elm$core$List$filter,
					$author$project$Domain$canBeAttested(m),
					remaining));
			if (awaiting > 0) {
				return $elm$core$Result$Ok(
					_Utils_Tuple2(
						m,
						A2(
							$author$project$Domain$HoldParentCompletion,
							'awaiting_verification',
							$author$project$Domain$ItemsAwaitingVerification(awaiting))));
			} else {
				if (blocked > 0) {
					return $elm$core$Result$Ok(
						_Utils_Tuple2(
							m,
							A2(
								$author$project$Domain$HoldParentCompletion,
								'blocked',
								$author$project$Domain$BlockedItems(blocked))));
				} else {
					if ((attestable > 0) && _Utils_eq(attestable, outstanding)) {
						return $elm$core$Result$Ok(
							_Utils_Tuple2(
								m,
								A2(
									$author$project$Domain$HoldParentCompletion,
									'semantic_attestation_required',
									$author$project$Domain$ItemsAwaitingSemanticAttestation(attestable))));
					} else {
						if (outstanding > 0) {
							return $elm$core$Result$Ok(
								_Utils_Tuple2(
									m,
									A2(
										$author$project$Domain$HoldParentCompletion,
										'unfinished',
										$author$project$Domain$UnfinishedMandatoryItems(outstanding))));
						} else {
							if (!rootDisposed) {
								return $elm$core$Result$Ok(
									_Utils_Tuple2(
										m,
										A2($author$project$Domain$HoldParentCompletion, 'parent_condition_unverified', $author$project$Domain$ParentCompletionConditionUnverified)));
							} else {
								var _v0 = A2(
									$author$project$Transition$advance,
									'evaluate_completion',
									_Utils_update(
										m,
										{
											status: $author$project$Domain$Terminal(
												$author$project$Domain$DispositionCompleted('parent_completion_authorized'))
										}));
								var advanced = _v0.a;
								return $elm$core$Result$Ok(
									_Utils_Tuple2(
										advanced,
										$author$project$Domain$AuthorizeParentCompletion(advanced.revision)));
							}
						}
					}
				}
			}
		},
		$author$project$Transition$requireActive(model));
};
var $author$project$Domain$AlreadyInitialized = {$: 'AlreadyInitialized'};
var $author$project$Domain$EmptyObjective = {$: 'EmptyObjective'};
var $author$project$Domain$Initialized = {$: 'Initialized'};
var $author$project$Transition$rootItem = F3(
	function (parent, revision, assurance) {
		return {
			assuranceRequirement: assurance,
			attestations: _List_Nil,
			blockers: _List_Nil,
			chargedRoundIds: _List_Nil,
			checkpoint: $elm$core$Maybe$Nothing,
			childItemIds: _List_Nil,
			conditionId: $author$project$Domain$conditionIdFor(parent.completionCondition),
			createdRevision: revision,
			dependencies: _List_Nil,
			evidenceRefs: _List_Nil,
			itemId: 'root',
			nextAction: $elm$core$Maybe$Nothing,
			parentItemId: $elm$core$Maybe$Nothing,
			pendingRequestRevision: $elm$core$Maybe$Nothing,
			receipts: _List_Nil,
			state: $author$project$Domain$InProgress,
			title: parent.objective,
			updatedRevision: revision,
			verificationCondition: parent.completionCondition,
			withdrawalReason: $elm$core$Maybe$Nothing,
			yieldCount: 0
		};
	});
var $author$project$Transition$initialize = F2(
	function (payload, model) {
		if (!_Utils_eq(model.status, $author$project$Domain$Uninitialized)) {
			return $elm$core$Result$Err($author$project$Domain$AlreadyInitialized);
		} else {
			if ($elm$core$String$trim(payload.objective) === '') {
				return $elm$core$Result$Err($author$project$Domain$EmptyObjective);
			} else {
				var parent = {completionCondition: payload.completionCondition, objective: payload.objective};
				var root = A3($author$project$Transition$rootItem, parent, 1, payload.rootAssurance);
				var seeded = _Utils_update(
					model,
					{
						activeItemId: $elm$core$Maybe$Nothing,
						completionPolicy: payload.completionPolicy,
						items: A2(
							$elm$core$List$cons,
							root,
							A2(
								$elm$core$List$map,
								$author$project$Transition$buildItem(1),
								payload.items)),
						lastTransitionId: $elm$core$Maybe$Just(
							A3($author$project$Domain$transitionIdFor, payload.sessionId, 1, 'initialize')),
						parent: $elm$core$Maybe$Just(parent),
						quantum: {
							roundLimit: (payload.roundLimit > 0) ? payload.roundLimit : $author$project$Domain$initialQuantumLimit,
							roundsUsed: 0
						},
						revision: 1,
						sessionId: payload.sessionId,
						status: $author$project$Domain$Initialized,
						suspended: false,
						taskId: payload.taskId,
						terminalReason: $elm$core$Maybe$Nothing
					});
				return A2(
					$elm$core$Result$map,
					function (_v0) {
						return _Utils_Tuple2(
							seeded,
							A2(
								$author$project$Domain$PersistSnapshot,
								1,
								A3($author$project$Domain$transitionIdFor, payload.sessionId, 1, 'initialize')));
					},
					A2(
						$author$project$Transition$validateSpecs,
						_Utils_update(
							model,
							{
								items: _List_fromArray(
									[root])
							}),
						payload.items));
			}
		}
	});
var $author$project$Transition$observeProgress = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					if (!$author$project$Transition$isOpen(item.state)) {
						return $elm$core$Result$Err(
							$author$project$Domain$ItemNotEligible(payload.itemId));
					} else {
						var novel = payload.evidenceBearing ? A2(
							$elm$core$List$filter,
							function (ref) {
								return !A2($elm$core$List$member, ref, item.evidenceRefs);
							},
							payload.evidenceRefs) : _List_Nil;
						return $elm$core$List$isEmpty(novel) ? $elm$core$Result$Ok(
							_Utils_Tuple2(m, $author$project$Domain$NoEffect)) : A2(
							$elm$core$Result$map,
							function (_v1) {
								var next = _v1.a;
								return A2($author$project$Transition$advance, 'observe_progress', next);
							},
							$elm$core$Result$Ok(
								_Utils_Tuple2(
									A3(
										$author$project$Transition$updateItem,
										payload.itemId,
										function (target) {
											return _Utils_update(
												target,
												{
													evidenceRefs: A2($author$project$Transition$appendUnique, target.evidenceRefs, novel),
													state: _Utils_eq(target.state, $author$project$Domain$Pending) ? $author$project$Domain$InProgress : target.state,
													updatedRevision: m.revision + 1
												});
										},
										m),
									$author$project$Domain$NoEffect)));
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Domain$InactiveItemExecution = function (a) {
	return {$: 'InactiveItemExecution', a: a};
};
var $author$project$Domain$QuantumExpiryAsCompletion = function (a) {
	return {$: 'QuantumExpiryAsCompletion', a: a};
};
var $author$project$Domain$QuantumRoundBeforeSelection = function (a) {
	return {$: 'QuantumRoundBeforeSelection', a: a};
};
var $author$project$Domain$YieldToParent = F3(
	function (a, b, c) {
		return {$: 'YieldToParent', a: a, b: b, c: c};
	});
var $elm$core$Basics$ge = _Utils_ge;
var $author$project$Transition$replaceItem = F2(
	function (replacement, items) {
		return A2(
			$elm$core$List$map,
			function (item) {
				return _Utils_eq(item.itemId, replacement.itemId) ? replacement : item;
			},
			items);
	});
var $author$project$Transition$unfinishedState = function (state) {
	return _Utils_eq(state, $author$project$Domain$AwaitingVerification) ? $author$project$Domain$AwaitingVerification : $author$project$Domain$InProgress;
};
var $author$project$Transition$recordRound = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					if ($author$project$Transition$isDisposed(item.state)) {
						return $elm$core$Result$Err(
							$author$project$Domain$QuantumExpiryAsCompletion(payload.itemId));
					} else {
						if (!_Utils_eq(
							m.activeItemId,
							$elm$core$Maybe$Just(payload.itemId))) {
							return $elm$core$Result$Err(
								$author$project$Domain$InactiveItemExecution(payload.itemId));
						} else {
							if ($elm$core$String$trim(payload.roundId) === '') {
								return $elm$core$Result$Err(
									$author$project$Domain$QuantumRoundBeforeSelection(payload.itemId));
							} else {
								if (A2(
									$elm$core$List$any,
									function (candidate) {
										return A2($elm$core$List$member, payload.roundId, candidate.chargedRoundIds);
									},
									m.items)) {
									return $elm$core$Result$Ok(
										_Utils_Tuple2(m, $author$project$Domain$NoEffect));
								} else {
									var roundsUsed = m.quantum.roundsUsed + 1;
									var exhausted = _Utils_cmp(roundsUsed, m.quantum.roundLimit) > -1;
									var charged = _Utils_update(
										item,
										{
											chargedRoundIds: _Utils_ap(
												item.chargedRoundIds,
												_List_fromArray(
													[payload.roundId])),
											updatedRevision: m.revision + 1
										});
									if (exhausted) {
										var _v1 = A2(
											$author$project$Transition$advance,
											'record_round',
											_Utils_update(
												m,
												{
													activeItemId: $elm$core$Maybe$Nothing,
													items: A2(
														$author$project$Transition$replaceItem,
														_Utils_update(
															charged,
															{
																state: $author$project$Transition$unfinishedState(item.state)
															}),
														m.items),
													quantum: {roundLimit: m.quantum.roundLimit, roundsUsed: 0}
												}));
										var advanced = _v1.a;
										return $elm$core$Result$Ok(
											_Utils_Tuple2(
												advanced,
												A3($author$project$Domain$YieldToParent, 'quantum_expired', payload.itemId, advanced.revision)));
									} else {
										var _v2 = A2(
											$author$project$Transition$advance,
											'record_round',
											_Utils_update(
												m,
												{
													items: A2($author$project$Transition$replaceItem, charged, m.items),
													quantum: {roundLimit: m.quantum.roundLimit, roundsUsed: roundsUsed}
												}));
										var advanced = _v2.a;
										var persistEffect = _v2.b;
										return $elm$core$Result$Ok(
											_Utils_Tuple2(advanced, persistEffect));
									}
								}
							}
						}
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $elm$core$Basics$composeL = F3(
	function (g, f, x) {
		return g(
			f(x));
	});
var $elm$core$List$all = F2(
	function (isOkay, list) {
		return !A2(
			$elm$core$List$any,
			A2($elm$core$Basics$composeL, $elm$core$Basics$not, isOkay),
			list);
	});
var $author$project$Domain$childrenResolved = F2(
	function (model, parent) {
		return A2(
			$elm$core$List$all,
			function (childId) {
				var _v0 = A2($author$project$Domain$findItem, childId, model);
				if (_v0.$ === 'Just') {
					var child = _v0.a;
					return $author$project$Domain$hasTerminalDisposition(child.state);
				} else {
					return false;
				}
			},
			parent.childItemIds);
	});
var $author$project$Transition$mayRequestVerification = F2(
	function (m, item) {
		return (_Utils_eq(item.state, $author$project$Domain$Pending) || _Utils_eq(item.state, $author$project$Domain$InProgress)) ? true : (_Utils_eq(item.state, $author$project$Domain$Decomposed) ? A2($author$project$Domain$childrenResolved, m, item) : false);
	});
var $author$project$Transition$requestVerification = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					return (!A2($author$project$Transition$mayRequestVerification, m, item)) ? $elm$core$Result$Err(
						$author$project$Domain$ItemNotEligible(payload.itemId)) : A2(
						$elm$core$Result$map,
						function (_v1) {
							var next = _v1.a;
							return A2($author$project$Transition$advance, 'request_verification', next);
						},
						$elm$core$Result$Ok(
							_Utils_Tuple2(
								A3(
									$author$project$Transition$updateItem,
									payload.itemId,
									function (target) {
										return _Utils_update(
											target,
											{
												pendingRequestRevision: $elm$core$Maybe$Just(m.revision + 1),
												state: $author$project$Domain$AwaitingVerification,
												updatedRevision: m.revision + 1
											});
									},
									A2($author$project$Transition$clearActive, payload.itemId, m)),
								$author$project$Domain$NoEffect)));
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Domain$SessionMismatch = F2(
	function (a, b) {
		return {$: 'SessionMismatch', a: a, b: b};
	});
var $author$project$Domain$SnapshotSchemaUnsupported = function (a) {
	return {$: 'SnapshotSchemaUnsupported', a: a};
};
var $author$project$Domain$RequireHostVerification = {$: 'RequireHostVerification'};
var $author$project$Transition$upgradeSnapshot = function (snapshot) {
	return _Utils_eq(snapshot.schemaVersion, $author$project$Domain$schemaVersion) ? $elm$core$Maybe$Just(snapshot) : ((snapshot.schemaVersion === 2) ? $elm$core$Maybe$Just(
		_Utils_update(
			snapshot,
			{
				completionPolicy: $author$project$Domain$HostVerificationOnly,
				items: A2(
					$elm$core$List$map,
					function (item) {
						return _Utils_update(
							item,
							{assuranceRequirement: $author$project$Domain$RequireHostVerification, attestations: _List_Nil});
					},
					snapshot.items),
				schemaVersion: $author$project$Domain$schemaVersion
			})) : $elm$core$Maybe$Nothing);
};
var $author$project$Transition$restoreSnapshot = F2(
	function (snapshot, model) {
		if (!_Utils_eq(model.status, $author$project$Domain$Uninitialized)) {
			return $elm$core$Result$Err($author$project$Domain$AlreadyInitialized);
		} else {
			if ($elm$core$String$trim(snapshot.sessionId) === '') {
				return $elm$core$Result$Err(
					A2($author$project$Domain$SessionMismatch, snapshot.sessionId, ''));
			} else {
				var _v0 = $author$project$Transition$upgradeSnapshot(snapshot);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$SnapshotSchemaUnsupported(snapshot.schemaVersion));
				} else {
					var upgraded = _v0.a;
					return $elm$core$Result$Ok(
						_Utils_Tuple2(
							_Utils_update(
								upgraded,
								{
									activeItemId: $elm$core$Maybe$Nothing,
									lastTransitionId: $elm$core$Maybe$Just(
										A3($author$project$Domain$transitionIdFor, upgraded.sessionId, upgraded.revision, 'restore_snapshot')),
									suspended: true
								}),
							$author$project$Domain$NoEffect));
				}
			}
		}
	});
var $author$project$Domain$DuplicateActiveExecution = function (a) {
	return {$: 'DuplicateActiveExecution', a: a};
};
var $author$project$Transition$selectItem = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					var _v1 = A2($author$project$Transition$eligibilityRefusal, m, item);
					if (_v1.$ === 'Just') {
						switch (_v1.a.$) {
							case 'RefusedBlocked':
								var _v2 = _v1.a;
								return $elm$core$Result$Err(
									$author$project$Domain$UnresolvedBlockers(payload.itemId));
							case 'RefusedDependency':
								var _v3 = _v1.a;
								return $elm$core$Result$Err(
									$author$project$Domain$UnresolvedBlockers(payload.itemId));
							default:
								return $elm$core$Result$Err(
									$author$project$Domain$ItemNotEligible(payload.itemId));
						}
					} else {
						var _v4 = m.activeItemId;
						if (_v4.$ === 'Just') {
							var active = _v4.a;
							return _Utils_eq(active, payload.itemId) ? $elm$core$Result$Ok(
								_Utils_Tuple2(m, $author$project$Domain$NoEffect)) : $elm$core$Result$Err(
								$author$project$Domain$DuplicateActiveExecution(active));
						} else {
							return A2(
								$elm$core$Result$map,
								function (_v5) {
									var next = _v5.a;
									return A2($author$project$Transition$advance, 'select_item', next);
								},
								$elm$core$Result$Ok(
									_Utils_Tuple2(
										A3(
											$author$project$Transition$updateItem,
											payload.itemId,
											function (target) {
												return _Utils_update(
													target,
													{state: $author$project$Domain$InProgress, updatedRevision: m.revision + 1});
											},
											_Utils_update(
												m,
												{
													activeItemId: $elm$core$Maybe$Just(payload.itemId),
													quantum: {roundLimit: m.quantum.roundLimit, roundsUsed: 0}
												})),
										$author$project$Domain$NoEffect)));
						}
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Transition$unblockItem = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					if (!_Utils_eq(item.state, $author$project$Domain$Blocked)) {
						return $elm$core$Result$Err(
							$author$project$Domain$ItemNotEligible(payload.itemId));
					} else {
						var remaining = A2(
							$elm$core$List$filter,
							function (blocker) {
								return !A2($elm$core$List$member, blocker, payload.resolved);
							},
							item.blockers);
						return A2(
							$elm$core$Result$map,
							function (_v1) {
								var next = _v1.a;
								return A2($author$project$Transition$advance, 'unblock_item', next);
							},
							$elm$core$Result$Ok(
								_Utils_Tuple2(
									A3(
										$author$project$Transition$updateItem,
										payload.itemId,
										function (target) {
											return _Utils_update(
												target,
												{
													blockers: remaining,
													state: $elm$core$List$isEmpty(remaining) ? $author$project$Domain$Pending : $author$project$Domain$Blocked,
													updatedRevision: m.revision + 1
												});
										},
										m),
									$author$project$Domain$NoEffect)));
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Transition$withActive = F3(
	function (opName, transform, model) {
		return A2(
			$elm$core$Result$map,
			function (m) {
				return A2(
					$author$project$Transition$advance,
					opName,
					transform(m));
			},
			$author$project$Transition$requireActive(model));
	});
var $author$project$Domain$SilentDeletion = function (a) {
	return {$: 'SilentDeletion', a: a};
};
var $author$project$Transition$withdrawItem = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					return ($elm$core$String$trim(payload.reason) === '') ? $elm$core$Result$Err(
						$author$project$Domain$SilentDeletion(payload.itemId)) : ((_Utils_eq(item.state, $author$project$Domain$Verified) || _Utils_eq(item.state, $author$project$Domain$Withdrawn)) ? $elm$core$Result$Err(
						$author$project$Domain$ItemNotEligible(payload.itemId)) : A2(
						$elm$core$Result$map,
						function (_v1) {
							var next = _v1.a;
							return A2($author$project$Transition$advance, 'withdraw_item', next);
						},
						$elm$core$Result$Ok(
							_Utils_Tuple2(
								A3(
									$author$project$Transition$updateItem,
									payload.itemId,
									function (target) {
										return _Utils_update(
											target,
											{
												state: $author$project$Domain$Withdrawn,
												updatedRevision: m.revision + 1,
												withdrawalReason: $elm$core$Maybe$Just(payload.reason)
											});
									},
									A2($author$project$Transition$clearActive, payload.itemId, m)),
								$author$project$Domain$NoEffect))));
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Transition$yieldQuantum = F2(
	function (payload, model) {
		return A2(
			$elm$core$Result$andThen,
			function (m) {
				var _v0 = A2($author$project$Domain$findItem, payload.itemId, m);
				if (_v0.$ === 'Nothing') {
					return $elm$core$Result$Err(
						$author$project$Domain$UnknownItem(payload.itemId));
				} else {
					var item = _v0.a;
					if ($author$project$Transition$isDisposed(item.state)) {
						return $elm$core$Result$Err(
							$author$project$Domain$QuantumExpiryAsCompletion(payload.itemId));
					} else {
						if (!_Utils_eq(
							m.activeItemId,
							$elm$core$Maybe$Just(payload.itemId))) {
							return $elm$core$Result$Err(
								$author$project$Domain$InactiveItemExecution(payload.itemId));
						} else {
							var resetQuantum = {roundLimit: m.quantum.roundLimit, roundsUsed: 0};
							var bumped = _Utils_update(
								item,
								{updatedRevision: m.revision + 1, yieldCount: item.yieldCount + 1});
							var outcome = function () {
								var _v4 = payload.disposition;
								switch (_v4.$) {
									case 'QuantumContinue':
										return $elm$core$Result$Ok(
											_Utils_Tuple2(
												_Utils_update(
													m,
													{
														items: A2($author$project$Transition$replaceItem, bumped, m.items),
														quantum: resetQuantum
													}),
												$elm$core$Maybe$Nothing));
									case 'QuantumYield':
										return $elm$core$Result$Ok(
											_Utils_Tuple2(
												_Utils_update(
													m,
													{
														activeItemId: $elm$core$Maybe$Nothing,
														items: A2(
															$author$project$Transition$replaceItem,
															_Utils_update(
																bumped,
																{
																	state: $author$project$Transition$unfinishedState(item.state)
																}),
															m.items),
														quantum: resetQuantum
													}),
												$elm$core$Maybe$Just('quantum_yield')));
									case 'QuantumBlock':
										var reason = _v4.a;
										return $elm$core$Result$Ok(
											_Utils_Tuple2(
												_Utils_update(
													m,
													{
														activeItemId: $elm$core$Maybe$Nothing,
														items: A2(
															$author$project$Transition$replaceItem,
															_Utils_update(
																bumped,
																{
																	blockers: A2(
																		$author$project$Transition$appendUnique,
																		item.blockers,
																		_List_fromArray(
																			[reason])),
																	state: $author$project$Domain$Blocked
																}),
															m.items),
														quantum: resetQuantum
													}),
												$elm$core$Maybe$Just('quantum_block')));
									default:
										return $elm$core$Result$Ok(
											_Utils_Tuple2(
												_Utils_update(
													m,
													{
														activeItemId: $elm$core$Maybe$Nothing,
														items: A2(
															$author$project$Transition$replaceItem,
															_Utils_update(
																bumped,
																{
																	state: $author$project$Transition$unfinishedState(item.state)
																}),
															m.items),
														quantum: resetQuantum
													}),
												$elm$core$Maybe$Just('quantum_refine')));
								}
							}();
							return A2(
								$elm$core$Result$map,
								function (_v1) {
									var next = _v1.a;
									var mDisposition = _v1.b;
									var _v2 = A2($author$project$Transition$advance, 'quantum_yield', next);
									var advanced = _v2.a;
									var persistEffect = _v2.b;
									return _Utils_Tuple2(
										advanced,
										function () {
											if (mDisposition.$ === 'Just') {
												var name = mDisposition.a;
												return A3($author$project$Domain$YieldToParent, name, payload.itemId, advanced.revision);
											} else {
												return persistEffect;
											}
										}());
								},
								outcome);
						}
					}
				}
			},
			A2(
				$elm$core$Result$andThen,
				$author$project$Transition$requireRevision(payload.expectRevision),
				$author$project$Transition$requireActive(model)));
	});
var $author$project$Transition$step = F2(
	function (msg, model) {
		switch (msg.$) {
			case 'Initialize':
				var payload = msg.a;
				return A2($author$project$Transition$initialize, payload, model);
			case 'RestoreSnapshot':
				var snapshot = msg.a;
				return A2($author$project$Transition$restoreSnapshot, snapshot, model);
			case 'ProposeBreakdown':
				var payload = msg.a;
				return A5($author$project$Transition$breakdown, 'propose_breakdown', payload.parentItemId, payload.items, payload.expectRevision, model);
			case 'DecomposeItem':
				var payload = msg.a;
				return A5($author$project$Transition$breakdown, 'decompose_item', payload.itemId, payload.items, payload.expectRevision, model);
			case 'SelectItem':
				var payload = msg.a;
				return A2($author$project$Transition$selectItem, payload, model);
			case 'ObserveProgress':
				var payload = msg.a;
				return A2($author$project$Transition$observeProgress, payload, model);
			case 'CheckpointItem':
				var payload = msg.a;
				return A2($author$project$Transition$checkpointItem, payload, model);
			case 'YieldQuantum':
				var payload = msg.a;
				return A2($author$project$Transition$yieldQuantum, payload, model);
			case 'BlockItem':
				var payload = msg.a;
				return A2($author$project$Transition$blockItem, payload, model);
			case 'UnblockItem':
				var payload = msg.a;
				return A2($author$project$Transition$unblockItem, payload, model);
			case 'RequestVerification':
				var payload = msg.a;
				return A2($author$project$Transition$requestVerification, payload, model);
			case 'ConsumeVerification':
				var payload = msg.a;
				return A2($author$project$Transition$consumeVerification, payload, model);
			case 'AttestCompletion':
				var payload = msg.a;
				return A2($author$project$Transition$attestCompletion, payload, model);
			case 'WithdrawItem':
				var payload = msg.a;
				return A2($author$project$Transition$withdrawItem, payload, model);
			case 'RecordRound':
				var payload = msg.a;
				return A2($author$project$Transition$recordRound, payload, model);
			case 'Suspend':
				return A3(
					$author$project$Transition$withActive,
					'suspend',
					function (m) {
						return _Utils_update(
							m,
							{suspended: true});
					},
					model);
			case 'Resume':
				return A3(
					$author$project$Transition$withActive,
					'resume',
					function (m) {
						return _Utils_update(
							m,
							{suspended: false});
					},
					model);
			case 'EvaluateCompletion':
				return $author$project$Transition$evaluateCompletion(model);
			default:
				var payload = msg.a;
				return A2($author$project$Transition$cancel, payload, model);
		}
	});
var $author$project$Transition$apply = F2(
	function (msg, model) {
		var _v0 = A2($author$project$Transition$step, msg, model);
		if (_v0.$ === 'Ok') {
			var result = _v0.a;
			return result;
		} else {
			var violation = _v0.a;
			return _Utils_Tuple2(
				model,
				$author$project$Domain$RefuseTransition(violation));
		}
	});
var $elm$json$Json$Decode$decodeValue = _Json_run;
var $author$project$Codec$holdCount = function (hold) {
	switch (hold.$) {
		case 'UnfinishedMandatoryItems':
			var count = hold.a;
			return count;
		case 'ItemsAwaitingVerification':
			var count = hold.a;
			return count;
		case 'BlockedItems':
			var count = hold.a;
			return count;
		case 'ItemsAwaitingSemanticAttestation':
			var count = hold.a;
			return count;
		case 'ParentCompletionConditionUnverified':
			return 0;
		default:
			return 0;
	}
};
var $author$project$Codec$holdName = function (hold) {
	switch (hold.$) {
		case 'UnfinishedMandatoryItems':
			return 'unfinished_mandatory_items';
		case 'ItemsAwaitingVerification':
			return 'items_awaiting_verification';
		case 'BlockedItems':
			return 'blocked_items';
		case 'ItemsAwaitingSemanticAttestation':
			return 'items_awaiting_semantic_attestation';
		case 'ParentCompletionConditionUnverified':
			return 'parent_completion_condition_unverified';
		default:
			return 'no_authorized_host_verifier';
	}
};
var $elm$json$Json$Encode$int = _Json_wrap;
var $author$project$Codec$violationLabel = function (violation) {
	switch (violation.$) {
		case 'StaleRevision':
			var expected = violation.a;
			var actual = violation.b;
			return 'stale_revision:' + ($elm$core$String$fromInt(expected) + (':' + $elm$core$String$fromInt(actual)));
		case 'UnknownItem':
			var itemId = violation.a;
			return 'unknown_item:' + itemId;
		case 'DuplicateItemId':
			var itemId = violation.a;
			return 'duplicate_item_id:' + itemId;
		case 'DuplicateActiveExecution':
			var itemId = violation.a;
			return 'duplicate_active_execution:' + itemId;
		case 'CyclicDependency':
			var itemId = violation.a;
			return 'cyclic_dependency:' + itemId;
		case 'SelfDependency':
			var itemId = violation.a;
			return 'self_dependency:' + itemId;
		case 'VerificationNotFromHost':
			var source = violation.a;
			return 'verification_not_from_host:' + source;
		case 'VerificationWithoutRequest':
			var itemId = violation.a;
			return 'verification_without_request:' + itemId;
		case 'QuantumExpiryAsCompletion':
			var itemId = violation.a;
			return 'quantum_expiry_as_completion:' + itemId;
		case 'SilentDeletion':
			var itemId = violation.a;
			return 'silent_deletion:' + itemId;
		case 'ImplicitScopeExpansion':
			var itemId = violation.a;
			return 'implicit_scope_expansion:' + itemId;
		case 'ItemNotEligible':
			var itemId = violation.a;
			return 'item_not_eligible:' + itemId;
		case 'UnresolvedBlockers':
			var itemId = violation.a;
			return 'unresolved_blockers:' + itemId;
		case 'DuplicateReceipt':
			var receiptId = violation.a;
			return 'duplicate_receipt:' + receiptId;
		case 'SnapshotSchemaUnsupported':
			var version = violation.a;
			return 'snapshot_schema_unsupported:' + $elm$core$String$fromInt(version);
		case 'InactiveItemExecution':
			var itemId = violation.a;
			return 'inactive_item_execution:' + itemId;
		case 'VerificationConditionMismatch':
			var itemId = violation.a;
			return 'verification_condition_mismatch:' + itemId;
		case 'VerificationRequestMismatch':
			var itemId = violation.a;
			return 'verification_request_mismatch:' + itemId;
		case 'QuantumRoundBeforeSelection':
			var itemId = violation.a;
			return 'quantum_round_without_identity:' + itemId;
		case 'AttestationNotAuthorized':
			var itemId = violation.a;
			return 'attestation_not_authorized:' + itemId;
		case 'HostVerificationRequired':
			var itemId = violation.a;
			return 'host_verification_required:' + itemId;
		case 'AttestationWithoutRequest':
			var itemId = violation.a;
			return 'attestation_without_request:' + itemId;
		case 'AttestationConditionMismatch':
			var itemId = violation.a;
			return 'attestation_condition_mismatch:' + itemId;
		case 'AttestationRequestMismatch':
			var itemId = violation.a;
			return 'attestation_request_mismatch:' + itemId;
		case 'AttestationAccountRequired':
			var itemId = violation.a;
			return 'attestation_account_required:' + itemId;
		case 'AttestationEvidenceUnresolved':
			var itemId = violation.a;
			return 'attestation_evidence_unresolved:' + itemId;
		case 'DuplicateAttestation':
			var attestationId = violation.a;
			return 'duplicate_attestation:' + attestationId;
		case 'TerminalLedgerFrozen':
			var disposition = violation.a;
			return 'terminal_ledger_frozen:' + disposition;
		case 'SessionMismatch':
			var expected = violation.a;
			var actual = violation.b;
			return 'session_mismatch:' + (expected + (':' + actual));
		case 'BreakdownTooLarge':
			var count = violation.a;
			return 'breakdown_too_large:' + $elm$core$String$fromInt(count);
		case 'CompletionFromChildrenOnly':
			var itemId = violation.a;
			return 'completion_from_children_only:' + itemId;
		case 'UninitializedLedger':
			return 'uninitialized_ledger';
		case 'AlreadyInitialized':
			return 'already_initialized';
		case 'MissingParentAuthority':
			return 'missing_parent_authority';
		default:
			return 'empty_objective';
	}
};
var $author$project$Codec$encodeEffect = function (effect) {
	switch (effect.$) {
		case 'PersistSnapshot':
			var revision = effect.a;
			var transitionId = effect.b;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('persist_snapshot')),
						_Utils_Tuple2(
						'revision',
						$elm$json$Json$Encode$int(revision)),
						_Utils_Tuple2(
						'transitionId',
						$elm$json$Json$Encode$string(transitionId))
					]));
		case 'YieldToParent':
			var disposition = effect.a;
			var itemId = effect.b;
			var revision = effect.c;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('yield_to_parent')),
						_Utils_Tuple2(
						'disposition',
						$elm$json$Json$Encode$string(disposition)),
						_Utils_Tuple2(
						'itemId',
						$elm$json$Json$Encode$string(itemId)),
						_Utils_Tuple2(
						'revision',
						$elm$json$Json$Encode$int(revision))
					]));
		case 'AuthorizeParentCompletion':
			var revision = effect.a;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('authorize_parent_completion')),
						_Utils_Tuple2(
						'revision',
						$elm$json$Json$Encode$int(revision))
					]));
		case 'HoldParentCompletion':
			var reasonText = effect.a;
			var hold = effect.b;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('hold_parent_completion')),
						_Utils_Tuple2(
						'reason',
						$elm$json$Json$Encode$string(reasonText)),
						_Utils_Tuple2(
						'hold',
						$elm$json$Json$Encode$string(
							$author$project$Codec$holdName(hold))),
						_Utils_Tuple2(
						'count',
						$elm$json$Json$Encode$int(
							$author$project$Codec$holdCount(hold)))
					]));
		case 'RefuseTransition':
			var violation = effect.a;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('refuse_transition')),
						_Utils_Tuple2(
						'violation',
						$elm$json$Json$Encode$string(
							$author$project$Codec$violationLabel(violation)))
					]));
		default:
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('no_effect'))
					]));
	}
};
var $elm$json$Json$Encode$bool = _Json_wrap;
var $elm$json$Json$Encode$null = _Json_encodeNull;
var $author$project$Codec$encodeMaybe = F2(
	function (encoder, maybe) {
		if (maybe.$ === 'Just') {
			var value = maybe.a;
			return encoder(value);
		} else {
			return $elm$json$Json$Encode$null;
		}
	});
var $author$project$Codec$encodeParent = function (parent) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'objective',
				$elm$json$Json$Encode$string(parent.objective)),
				_Utils_Tuple2(
				'completionCondition',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, parent.completionCondition))
			]));
};
var $author$project$Domain$completionPolicyName = function (policy) {
	if (policy.$ === 'HostVerificationOnly') {
		return 'host_verification_only';
	} else {
		return 'semantic_attestation_authorized';
	}
};
var $author$project$Codec$encodePolicy = function (policy) {
	return $elm$json$Json$Encode$string(
		$author$project$Domain$completionPolicyName(policy));
};
var $author$project$Codec$encodeQuantum = function (quantum) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'roundsUsed',
				$elm$json$Json$Encode$int(quantum.roundsUsed)),
				_Utils_Tuple2(
				'roundLimit',
				$elm$json$Json$Encode$int(quantum.roundLimit))
			]));
};
var $author$project$Codec$terminalReasonOf = function (disposition) {
	switch (disposition.$) {
		case 'DispositionCancelled':
			var reason = disposition.a;
			return reason;
		case 'DispositionPartial':
			var reason = disposition.a;
			return reason;
		case 'DispositionScopeWithdrawn':
			var reason = disposition.a;
			return reason;
		default:
			var reason = disposition.a;
			return reason;
	}
};
var $author$project$Codec$encodeStatus = function (status) {
	switch (status.$) {
		case 'Uninitialized':
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('uninitialized'))
					]));
		case 'Initialized':
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('initialized'))
					]));
		default:
			var disposition = status.a;
			return $elm$json$Json$Encode$object(
				_List_fromArray(
					[
						_Utils_Tuple2(
						'kind',
						$elm$json$Json$Encode$string('terminal')),
						_Utils_Tuple2(
						'disposition',
						$elm$json$Json$Encode$string(
							$author$project$Domain$terminalDispositionName(disposition))),
						_Utils_Tuple2(
						'reason',
						$elm$json$Json$Encode$string(
							$author$project$Codec$terminalReasonOf(disposition)))
					]));
	}
};
var $author$project$Domain$assuranceRequirementName = function (requirement) {
	if (requirement.$ === 'RequireHostVerification') {
		return 'host_verification';
	} else {
		return 'semantic_attestation';
	}
};
var $author$project$Codec$encodeAssurance = function (requirement) {
	return $elm$json$Json$Encode$string(
		$author$project$Domain$assuranceRequirementName(requirement));
};
var $elm$json$Json$Encode$list = F2(
	function (func, entries) {
		return _Json_wrap(
			A3(
				$elm$core$List$foldl,
				_Json_addEntry(func),
				_Json_emptyArray(_Utils_Tuple0),
				entries));
	});
var $author$project$Codec$encodeStringList = function (values) {
	return A2($elm$json$Json$Encode$list, $elm$json$Json$Encode$string, values);
};
var $author$project$Codec$encodeAttestation = function (attestation) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'attestationId',
				$elm$json$Json$Encode$string(attestation.attestationId)),
				_Utils_Tuple2(
				'itemId',
				$elm$json$Json$Encode$string(attestation.itemId)),
				_Utils_Tuple2(
				'conditionId',
				$elm$json$Json$Encode$string(attestation.conditionId)),
				_Utils_Tuple2(
				'evidenceRefs',
				$author$project$Codec$encodeStringList(attestation.evidenceRefs)),
				_Utils_Tuple2(
				'account',
				$elm$json$Json$Encode$string(attestation.account)),
				_Utils_Tuple2(
				'limitations',
				$author$project$Codec$encodeStringList(attestation.limitations)),
				_Utils_Tuple2(
				'requestRevision',
				$elm$json$Json$Encode$int(attestation.requestRevision)),
				_Utils_Tuple2(
				'revision',
				$elm$json$Json$Encode$int(attestation.revision))
			]));
};
var $author$project$Codec$encodeCheckpoint = function (checkpoint) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'checkpointId',
				$elm$json$Json$Encode$string(checkpoint.checkpointId)),
				_Utils_Tuple2(
				'summary',
				$elm$json$Json$Encode$string(checkpoint.summary)),
				_Utils_Tuple2(
				'evidenceRefs',
				$author$project$Codec$encodeStringList(checkpoint.evidenceRefs)),
				_Utils_Tuple2(
				'nextAction',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, checkpoint.nextAction)),
				_Utils_Tuple2(
				'revision',
				$elm$json$Json$Encode$int(checkpoint.revision))
			]));
};
var $author$project$Codec$encodeSource = function (source) {
	return $elm$json$Json$Encode$string(
		$author$project$Domain$verificationSourceName(source));
};
var $author$project$Domain$verdictName = function (verdict) {
	switch (verdict.$) {
		case 'VerdictVerified':
			return 'verified';
		case 'VerdictUnverified':
			return 'unverified';
		default:
			return 'unavailable';
	}
};
var $author$project$Codec$encodeVerdict = function (verdict) {
	return $elm$json$Json$Encode$string(
		$author$project$Domain$verdictName(verdict));
};
var $author$project$Codec$encodeReceipt = function (receipt) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'receiptId',
				$elm$json$Json$Encode$string(receipt.receiptId)),
				_Utils_Tuple2(
				'itemId',
				$elm$json$Json$Encode$string(receipt.itemId)),
				_Utils_Tuple2(
				'source',
				$author$project$Codec$encodeSource(receipt.source)),
				_Utils_Tuple2(
				'verdict',
				$author$project$Codec$encodeVerdict(receipt.verdict)),
				_Utils_Tuple2(
				'revision',
				$elm$json$Json$Encode$int(receipt.revision)),
				_Utils_Tuple2(
				'conditionId',
				$elm$json$Json$Encode$string(receipt.conditionId)),
				_Utils_Tuple2(
				'requestRevision',
				$elm$json$Json$Encode$int(receipt.requestRevision))
			]));
};
var $author$project$Domain$workStateName = function (state) {
	switch (state.$) {
		case 'Pending':
			return 'pending';
		case 'InProgress':
			return 'in_progress';
		case 'Blocked':
			return 'blocked';
		case 'AwaitingVerification':
			return 'awaiting_verification';
		case 'Verified':
			return 'verified';
		case 'Attested':
			return 'attested';
		case 'Decomposed':
			return 'decomposed';
		default:
			return 'withdrawn';
	}
};
var $author$project$Codec$encodeState = function (state) {
	return $elm$json$Json$Encode$string(
		$author$project$Domain$workStateName(state));
};
var $author$project$Codec$encodeWorkItem = function (item) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'itemId',
				$elm$json$Json$Encode$string(item.itemId)),
				_Utils_Tuple2(
				'parentItemId',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, item.parentItemId)),
				_Utils_Tuple2(
				'title',
				$elm$json$Json$Encode$string(item.title)),
				_Utils_Tuple2(
				'state',
				$author$project$Codec$encodeState(item.state)),
				_Utils_Tuple2(
				'dependencies',
				$author$project$Codec$encodeStringList(item.dependencies)),
				_Utils_Tuple2(
				'blockers',
				$author$project$Codec$encodeStringList(item.blockers)),
				_Utils_Tuple2(
				'evidenceRefs',
				$author$project$Codec$encodeStringList(item.evidenceRefs)),
				_Utils_Tuple2(
				'checkpoint',
				A2($author$project$Codec$encodeMaybe, $author$project$Codec$encodeCheckpoint, item.checkpoint)),
				_Utils_Tuple2(
				'nextAction',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, item.nextAction)),
				_Utils_Tuple2(
				'verificationCondition',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, item.verificationCondition)),
				_Utils_Tuple2(
				'conditionId',
				$elm$json$Json$Encode$string(item.conditionId)),
				_Utils_Tuple2(
				'pendingRequestRevision',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$int, item.pendingRequestRevision)),
				_Utils_Tuple2(
				'receipts',
				A2($elm$json$Json$Encode$list, $author$project$Codec$encodeReceipt, item.receipts)),
				_Utils_Tuple2(
				'assuranceRequirement',
				$author$project$Codec$encodeAssurance(item.assuranceRequirement)),
				_Utils_Tuple2(
				'attestations',
				A2($elm$json$Json$Encode$list, $author$project$Codec$encodeAttestation, item.attestations)),
				_Utils_Tuple2(
				'childItemIds',
				$author$project$Codec$encodeStringList(item.childItemIds)),
				_Utils_Tuple2(
				'withdrawalReason',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, item.withdrawalReason)),
				_Utils_Tuple2(
				'yieldCount',
				$elm$json$Json$Encode$int(item.yieldCount)),
				_Utils_Tuple2(
				'chargedRoundIds',
				$author$project$Codec$encodeStringList(item.chargedRoundIds)),
				_Utils_Tuple2(
				'createdRevision',
				$elm$json$Json$Encode$int(item.createdRevision)),
				_Utils_Tuple2(
				'updatedRevision',
				$elm$json$Json$Encode$int(item.updatedRevision))
			]));
};
var $author$project$Codec$encodeModel = function (model) {
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'schemaVersion',
				$elm$json$Json$Encode$int(model.schemaVersion)),
				_Utils_Tuple2(
				'sessionId',
				$elm$json$Json$Encode$string(model.sessionId)),
				_Utils_Tuple2(
				'taskId',
				$elm$json$Json$Encode$string(model.taskId)),
				_Utils_Tuple2(
				'revision',
				$elm$json$Json$Encode$int(model.revision)),
				_Utils_Tuple2(
				'status',
				$author$project$Codec$encodeStatus(model.status)),
				_Utils_Tuple2(
				'parent',
				A2($author$project$Codec$encodeMaybe, $author$project$Codec$encodeParent, model.parent)),
				_Utils_Tuple2(
				'items',
				A2($elm$json$Json$Encode$list, $author$project$Codec$encodeWorkItem, model.items)),
				_Utils_Tuple2(
				'activeItemId',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, model.activeItemId)),
				_Utils_Tuple2(
				'quantum',
				$author$project$Codec$encodeQuantum(model.quantum)),
				_Utils_Tuple2(
				'suspended',
				$elm$json$Json$Encode$bool(model.suspended)),
				_Utils_Tuple2(
				'lastTransitionId',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, model.lastTransitionId)),
				_Utils_Tuple2(
				'terminalReason',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, model.terminalReason)),
				_Utils_Tuple2(
				'completionPolicy',
				$author$project$Codec$encodePolicy(model.completionPolicy))
			]));
};
var $author$project$Domain$activeObjective = function (model) {
	var _v0 = model.parent;
	if (_v0.$ === 'Just') {
		var parent = _v0.a;
		return $elm$core$Maybe$Just(parent.objective);
	} else {
		return $elm$core$Maybe$Nothing;
	}
};
var $author$project$Domain$attestedCount = function (model) {
	return $elm$core$List$length(
		A2(
			$elm$core$List$filter,
			function (item) {
				return _Utils_eq(item.state, $author$project$Domain$Attested);
			},
			model.items));
};
var $author$project$Domain$mandatoryOutstanding = function (model) {
	return A2(
		$elm$core$List$map,
		function ($) {
			return $.itemId;
		},
		$author$project$Domain$outstandingItems(model));
};
var $elm$core$Maybe$map = F2(
	function (f, maybe) {
		if (maybe.$ === 'Just') {
			var value = maybe.a;
			return $elm$core$Maybe$Just(
				f(value));
		} else {
			return $elm$core$Maybe$Nothing;
		}
	});
var $author$project$Domain$verifiedCount = function (model) {
	return $elm$core$List$length(
		A2(
			$elm$core$List$filter,
			function (item) {
				return _Utils_eq(item.state, $author$project$Domain$Verified);
			},
			model.items));
};
var $author$project$Codec$encodeProjection = function (model) {
	var current = function () {
		var _v1 = model.activeItemId;
		if (_v1.$ === 'Just') {
			var itemId = _v1.a;
			var _v2 = A2($author$project$Domain$findItem, itemId, model);
			if (_v2.$ === 'Just') {
				var item = _v2.a;
				return $elm$json$Json$Encode$string(item.title);
			} else {
				return $elm$json$Json$Encode$null;
			}
		} else {
			return $elm$json$Json$Encode$null;
		}
	}();
	var checkpointSummary = $elm$core$List$head(
		A2(
			$elm$core$List$filterMap,
			function (item) {
				return A2(
					$elm$core$Maybe$map,
					function ($) {
						return $.summary;
					},
					item.checkpoint);
			},
			$author$project$Domain$outstandingItems(model)));
	return $elm$json$Json$Encode$object(
		_List_fromArray(
			[
				_Utils_Tuple2(
				'schemaVersion',
				$elm$json$Json$Encode$int(model.schemaVersion)),
				_Utils_Tuple2(
				'sessionId',
				$elm$json$Json$Encode$string(model.sessionId)),
				_Utils_Tuple2(
				'taskId',
				$elm$json$Json$Encode$string(model.taskId)),
				_Utils_Tuple2(
				'revision',
				$elm$json$Json$Encode$int(model.revision)),
				_Utils_Tuple2(
				'activeObjective',
				A2(
					$author$project$Codec$encodeMaybe,
					$elm$json$Json$Encode$string,
					$author$project$Domain$activeObjective(model))),
				_Utils_Tuple2(
				'verifiedCount',
				$elm$json$Json$Encode$int(
					$author$project$Domain$verifiedCount(model))),
				_Utils_Tuple2(
				'attestedCount',
				$elm$json$Json$Encode$int(
					$author$project$Domain$attestedCount(model))),
				_Utils_Tuple2(
				'completionPolicy',
				$author$project$Codec$encodePolicy(model.completionPolicy)),
				_Utils_Tuple2(
				'outstandingCount',
				$elm$json$Json$Encode$int(
					$elm$core$List$length(
						$author$project$Domain$outstandingItems(model)))),
				_Utils_Tuple2(
				'blockedCount',
				$elm$json$Json$Encode$int(
					$author$project$Domain$blockedCount(model))),
				_Utils_Tuple2('currentItem', current),
				_Utils_Tuple2(
				'currentCheckpoint',
				A2($author$project$Codec$encodeMaybe, $elm$json$Json$Encode$string, checkpointSummary)),
				_Utils_Tuple2(
				'suspended',
				$elm$json$Json$Encode$bool(model.suspended)),
				_Utils_Tuple2(
				'terminal',
				function () {
					var _v0 = model.status;
					if (_v0.$ === 'Terminal') {
						var disposition = _v0.a;
						return $elm$json$Json$Encode$string(
							$author$project$Domain$terminalDispositionName(disposition));
					} else {
						return $elm$json$Json$Encode$null;
					}
				}()),
				_Utils_Tuple2(
				'mandatoryOutstanding',
				$author$project$Codec$encodeStringList(
					$author$project$Domain$mandatoryOutstanding(model)))
			]));
};
var $author$project$Main$Inbound = F3(
	function (base, msg, opId) {
		return {base: base, msg: msg, opId: opId};
	});
var $elm$json$Json$Decode$andThen = _Json_andThen;
var $author$project$Domain$AttestCompletion = function (a) {
	return {$: 'AttestCompletion', a: a};
};
var $author$project$Domain$AttestEvidence = F2(
	function (resolved, unresolved) {
		return {resolved: resolved, unresolved: unresolved};
	});
var $author$project$Domain$AttestPayload = F8(
	function (expectRevision, itemId, attestationId, conditionId, requestRevision, account, evidence, limitations) {
		return {account: account, attestationId: attestationId, conditionId: conditionId, evidence: evidence, expectRevision: expectRevision, itemId: itemId, limitations: limitations, requestRevision: requestRevision};
	});
var $author$project$Domain$BlockItem = function (a) {
	return {$: 'BlockItem', a: a};
};
var $author$project$Domain$BlockPayload = F3(
	function (expectRevision, itemId, blockers) {
		return {blockers: blockers, expectRevision: expectRevision, itemId: itemId};
	});
var $author$project$Domain$BreakdownPayload = F3(
	function (expectRevision, parentItemId, items) {
		return {expectRevision: expectRevision, items: items, parentItemId: parentItemId};
	});
var $author$project$Domain$Cancel = function (a) {
	return {$: 'Cancel', a: a};
};
var $author$project$Domain$CancelPayload = F2(
	function (expectRevision, reason) {
		return {expectRevision: expectRevision, reason: reason};
	});
var $author$project$Domain$CheckpointItem = function (a) {
	return {$: 'CheckpointItem', a: a};
};
var $author$project$Domain$CheckpointPayload = F6(
	function (expectRevision, itemId, checkpointId, summary, evidenceRefs, nextAction) {
		return {checkpointId: checkpointId, evidenceRefs: evidenceRefs, expectRevision: expectRevision, itemId: itemId, nextAction: nextAction, summary: summary};
	});
var $author$project$Domain$ConsumeVerification = function (a) {
	return {$: 'ConsumeVerification', a: a};
};
var $author$project$Domain$ConsumeVerificationPayload = F7(
	function (expectRevision, itemId, receiptId, source, verdict, conditionId, requestRevision) {
		return {conditionId: conditionId, expectRevision: expectRevision, itemId: itemId, receiptId: receiptId, requestRevision: requestRevision, source: source, verdict: verdict};
	});
var $author$project$Domain$DecomposeItem = function (a) {
	return {$: 'DecomposeItem', a: a};
};
var $author$project$Domain$DecomposePayload = F3(
	function (expectRevision, itemId, items) {
		return {expectRevision: expectRevision, itemId: itemId, items: items};
	});
var $author$project$Domain$EvaluateCompletion = {$: 'EvaluateCompletion'};
var $author$project$Domain$InitPayload = F8(
	function (sessionId, taskId, objective, completionCondition, roundLimit, items, completionPolicy, rootAssurance) {
		return {completionCondition: completionCondition, completionPolicy: completionPolicy, items: items, objective: objective, rootAssurance: rootAssurance, roundLimit: roundLimit, sessionId: sessionId, taskId: taskId};
	});
var $author$project$Domain$Initialize = function (a) {
	return {$: 'Initialize', a: a};
};
var $author$project$Domain$ObservePayload = F4(
	function (expectRevision, itemId, evidenceRefs, evidenceBearing) {
		return {evidenceBearing: evidenceBearing, evidenceRefs: evidenceRefs, expectRevision: expectRevision, itemId: itemId};
	});
var $author$project$Domain$ObserveProgress = function (a) {
	return {$: 'ObserveProgress', a: a};
};
var $author$project$Domain$ProposeBreakdown = function (a) {
	return {$: 'ProposeBreakdown', a: a};
};
var $author$project$Domain$RecordRound = function (a) {
	return {$: 'RecordRound', a: a};
};
var $author$project$Domain$RequestVerification = function (a) {
	return {$: 'RequestVerification', a: a};
};
var $author$project$Domain$RequestVerificationPayload = F2(
	function (expectRevision, itemId) {
		return {expectRevision: expectRevision, itemId: itemId};
	});
var $author$project$Domain$RestoreSnapshot = function (a) {
	return {$: 'RestoreSnapshot', a: a};
};
var $author$project$Domain$Resume = {$: 'Resume'};
var $author$project$Domain$RoundPayload = F3(
	function (expectRevision, itemId, roundId) {
		return {expectRevision: expectRevision, itemId: itemId, roundId: roundId};
	});
var $author$project$Domain$SelectItem = function (a) {
	return {$: 'SelectItem', a: a};
};
var $author$project$Domain$SelectPayload = F2(
	function (expectRevision, itemId) {
		return {expectRevision: expectRevision, itemId: itemId};
	});
var $author$project$Domain$Suspend = {$: 'Suspend'};
var $author$project$Domain$UnblockItem = function (a) {
	return {$: 'UnblockItem', a: a};
};
var $author$project$Domain$UnblockPayload = F3(
	function (expectRevision, itemId, resolved) {
		return {expectRevision: expectRevision, itemId: itemId, resolved: resolved};
	});
var $author$project$Domain$WithdrawItem = function (a) {
	return {$: 'WithdrawItem', a: a};
};
var $author$project$Domain$WithdrawPayload = F3(
	function (expectRevision, itemId, reason) {
		return {expectRevision: expectRevision, itemId: itemId, reason: reason};
	});
var $author$project$Domain$YieldPayload = F3(
	function (expectRevision, itemId, disposition) {
		return {disposition: disposition, expectRevision: expectRevision, itemId: itemId};
	});
var $author$project$Domain$YieldQuantum = function (a) {
	return {$: 'YieldQuantum', a: a};
};
var $elm$json$Json$Decode$bool = _Json_decodeBool;
var $author$project$Domain$QuantumBlock = function (a) {
	return {$: 'QuantumBlock', a: a};
};
var $author$project$Domain$QuantumContinue = {$: 'QuantumContinue'};
var $author$project$Domain$QuantumRefine = {$: 'QuantumRefine'};
var $author$project$Domain$QuantumYield = {$: 'QuantumYield'};
var $elm$json$Json$Decode$fail = _Json_fail;
var $elm$json$Json$Decode$field = _Json_decodeField;
var $elm$json$Json$Decode$map = _Json_map1;
var $elm$json$Json$Decode$oneOf = _Json_oneOf;
var $elm$json$Json$Decode$string = _Json_decodeString;
var $elm$json$Json$Decode$succeed = _Json_succeed;
var $author$project$Codec$decodeDisposition = A2(
	$elm$json$Json$Decode$andThen,
	function (raw) {
		switch (raw) {
			case 'continue':
				return $elm$json$Json$Decode$succeed($author$project$Domain$QuantumContinue);
			case 'yield':
				return $elm$json$Json$Decode$succeed($author$project$Domain$QuantumYield);
			case 'block':
				return $elm$json$Json$Decode$oneOf(
					_List_fromArray(
						[
							A2(
							$elm$json$Json$Decode$map,
							$author$project$Domain$QuantumBlock,
							A2($elm$json$Json$Decode$field, 'reason', $elm$json$Json$Decode$string)),
							$elm$json$Json$Decode$succeed(
							$author$project$Domain$QuantumBlock('unspecified'))
						]));
			case 'refine':
				return $elm$json$Json$Decode$succeed($author$project$Domain$QuantumRefine);
			default:
				var other = raw;
				return $elm$json$Json$Decode$fail('unknown quantum disposition: ' + other);
		}
	},
	A2($elm$json$Json$Decode$field, 'disposition', $elm$json$Json$Decode$string));
var $author$project$Domain$ItemSpec = F7(
	function (itemId, parentItemId, title, dependencies, verificationCondition, nextAction, assuranceRequirement) {
		return {assuranceRequirement: assuranceRequirement, dependencies: dependencies, itemId: itemId, nextAction: nextAction, parentItemId: parentItemId, title: title, verificationCondition: verificationCondition};
	});
var $author$project$Codec$decodeAssurance = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			A2(
			$elm$json$Json$Decode$andThen,
			function (raw) {
				switch (raw) {
					case 'host_verification':
						return $elm$json$Json$Decode$succeed($author$project$Domain$RequireHostVerification);
					case 'semantic_attestation':
						return $elm$json$Json$Decode$succeed($author$project$Domain$AllowSemanticAttestation);
					default:
						var other = raw;
						return $elm$json$Json$Decode$fail('unknown assurance requirement: ' + other);
				}
			},
			$elm$json$Json$Decode$string),
			$elm$json$Json$Decode$succeed($author$project$Domain$RequireHostVerification)
		]));
var $author$project$Codec$decodeOptionalAssurance = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			A2($elm$json$Json$Decode$field, 'assuranceRequirement', $author$project$Codec$decodeAssurance),
			$elm$json$Json$Decode$succeed($author$project$Domain$RequireHostVerification)
		]));
var $elm$json$Json$Decode$list = _Json_decodeList;
var $author$project$Codec$decodeStringList = $elm$json$Json$Decode$list($elm$json$Json$Decode$string);
var $elm$json$Json$Decode$map7 = _Json_map7;
var $elm$json$Json$Decode$maybe = function (decoder) {
	return $elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				A2($elm$json$Json$Decode$map, $elm$core$Maybe$Just, decoder),
				$elm$json$Json$Decode$succeed($elm$core$Maybe$Nothing)
			]));
};
var $author$project$Codec$decodeItemSpec = A8(
	$elm$json$Json$Decode$map7,
	$author$project$Domain$ItemSpec,
	A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'parentItemId', $elm$json$Json$Decode$string)),
	A2($elm$json$Json$Decode$field, 'title', $elm$json$Json$Decode$string),
	$elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				A2($elm$json$Json$Decode$field, 'dependencies', $author$project$Codec$decodeStringList),
				$elm$json$Json$Decode$succeed(_List_Nil)
			])),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'verificationCondition', $elm$json$Json$Decode$string)),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'nextAction', $elm$json$Json$Decode$string)),
	$author$project$Codec$decodeOptionalAssurance);
var $author$project$Codec$decodeItemSpecs = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			A2(
			$elm$json$Json$Decode$field,
			'items',
			$elm$json$Json$Decode$list($author$project$Codec$decodeItemSpec)),
			$elm$json$Json$Decode$succeed(_List_Nil)
		]));
var $author$project$Codec$decodePolicy = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			A2(
			$elm$json$Json$Decode$andThen,
			function (raw) {
				switch (raw) {
					case 'host_verification_only':
						return $elm$json$Json$Decode$succeed($author$project$Domain$HostVerificationOnly);
					case 'semantic_attestation_authorized':
						return $elm$json$Json$Decode$succeed($author$project$Domain$SemanticAttestationAuthorized);
					default:
						var other = raw;
						return $elm$json$Json$Decode$fail('unknown completion policy: ' + other);
				}
			},
			$elm$json$Json$Decode$string),
			$elm$json$Json$Decode$succeed($author$project$Domain$HostVerificationOnly)
		]));
var $author$project$Codec$decodeOptionalPolicy = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			A2($elm$json$Json$Decode$field, 'completionPolicy', $author$project$Codec$decodePolicy),
			$elm$json$Json$Decode$succeed($author$project$Domain$HostVerificationOnly)
		]));
var $author$project$Codec$decodeRootAssurance = $elm$json$Json$Decode$oneOf(
	_List_fromArray(
		[
			A2($elm$json$Json$Decode$field, 'rootAssurance', $author$project$Codec$decodeAssurance),
			$elm$json$Json$Decode$succeed($author$project$Domain$RequireHostVerification)
		]));
var $author$project$Domain$AssertedByModel = {$: 'AssertedByModel'};
var $author$project$Domain$InferredFromCommandExit = {$: 'InferredFromCommandExit'};
var $author$project$Domain$InferredFromStructure = {$: 'InferredFromStructure'};
var $author$project$Codec$decodeSource = A2(
	$elm$json$Json$Decode$andThen,
	function (raw) {
		switch (raw) {
			case 'host_observation':
				return $elm$json$Json$Decode$succeed($author$project$Domain$VerifiedByHostObservation);
			case 'model_assertion':
				return $elm$json$Json$Decode$succeed($author$project$Domain$AssertedByModel);
			case 'command_exit':
				return $elm$json$Json$Decode$succeed($author$project$Domain$InferredFromCommandExit);
			case 'structure':
				return $elm$json$Json$Decode$succeed($author$project$Domain$InferredFromStructure);
			default:
				var other = raw;
				return $elm$json$Json$Decode$fail('unknown verification source: ' + other);
		}
	},
	$elm$json$Json$Decode$string);
var $author$project$Domain$VerdictUnavailable = {$: 'VerdictUnavailable'};
var $author$project$Domain$VerdictUnverified = {$: 'VerdictUnverified'};
var $author$project$Domain$VerdictVerified = {$: 'VerdictVerified'};
var $author$project$Codec$decodeVerdict = A2(
	$elm$json$Json$Decode$andThen,
	function (raw) {
		switch (raw) {
			case 'verified':
				return $elm$json$Json$Decode$succeed($author$project$Domain$VerdictVerified);
			case 'unverified':
				return $elm$json$Json$Decode$succeed($author$project$Domain$VerdictUnverified);
			case 'unavailable':
				return $elm$json$Json$Decode$succeed($author$project$Domain$VerdictUnavailable);
			default:
				var other = raw;
				return $elm$json$Json$Decode$fail('unknown verdict: ' + other);
		}
	},
	$elm$json$Json$Decode$string);
var $elm$json$Json$Decode$int = _Json_decodeInt;
var $elm$json$Json$Decode$map2 = _Json_map2;
var $elm$json$Json$Decode$map3 = _Json_map3;
var $elm$json$Json$Decode$map4 = _Json_map4;
var $elm$json$Json$Decode$map6 = _Json_map6;
var $elm$json$Json$Decode$map8 = _Json_map8;
var $author$project$Codec$assembleModel = F3(
	function (head, body, tail) {
		return {activeItemId: body.activeItemId, completionPolicy: tail.completionPolicy, items: body.items, lastTransitionId: tail.lastTransitionId, parent: body.parent, quantum: body.quantum, revision: head.revision, schemaVersion: head.schemaVersion, sessionId: head.sessionId, status: head.status, suspended: tail.suspended, taskId: head.taskId, terminalReason: tail.terminalReason};
	});
var $author$project$Codec$ModelBody = F4(
	function (parent, items, activeItemId, quantum) {
		return {activeItemId: activeItemId, items: items, parent: parent, quantum: quantum};
	});
var $author$project$Codec$assembleItem = F3(
	function (head, body, tail) {
		return {
			assuranceRequirement: body.assuranceRequirement,
			attestations: body.attestations,
			blockers: body.blockers,
			chargedRoundIds: tail.chargedRoundIds,
			checkpoint: body.checkpoint,
			childItemIds: tail.childItemIds,
			conditionId: $author$project$Domain$conditionIdFor(body.verificationCondition),
			createdRevision: tail.createdRevision,
			dependencies: head.dependencies,
			evidenceRefs: body.evidenceRefs,
			itemId: head.itemId,
			nextAction: body.nextAction,
			parentItemId: head.parentItemId,
			pendingRequestRevision: body.pendingRequestRevision,
			receipts: tail.receipts,
			state: head.state,
			title: head.title,
			updatedRevision: tail.updatedRevision,
			verificationCondition: body.verificationCondition,
			withdrawalReason: tail.withdrawalReason,
			yieldCount: tail.yieldCount
		};
	});
var $author$project$Codec$ItemBody = F8(
	function (blockers, evidenceRefs, checkpoint, nextAction, verificationCondition, pendingRequestRevision, assuranceRequirement, attestations) {
		return {assuranceRequirement: assuranceRequirement, attestations: attestations, blockers: blockers, checkpoint: checkpoint, evidenceRefs: evidenceRefs, nextAction: nextAction, pendingRequestRevision: pendingRequestRevision, verificationCondition: verificationCondition};
	});
var $author$project$Domain$Attestation = F8(
	function (attestationId, itemId, conditionId, evidenceRefs, account, limitations, requestRevision, revision) {
		return {account: account, attestationId: attestationId, conditionId: conditionId, evidenceRefs: evidenceRefs, itemId: itemId, limitations: limitations, requestRevision: requestRevision, revision: revision};
	});
var $author$project$Codec$decodeAttestation = A9(
	$elm$json$Json$Decode$map8,
	$author$project$Domain$Attestation,
	A2($elm$json$Json$Decode$field, 'attestationId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'conditionId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'evidenceRefs', $author$project$Codec$decodeStringList),
	A2($elm$json$Json$Decode$field, 'account', $elm$json$Json$Decode$string),
	$elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				A2($elm$json$Json$Decode$field, 'limitations', $author$project$Codec$decodeStringList),
				$elm$json$Json$Decode$succeed(_List_Nil)
			])),
	A2($elm$json$Json$Decode$field, 'requestRevision', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'revision', $elm$json$Json$Decode$int));
var $author$project$Domain$Checkpoint = F5(
	function (checkpointId, summary, evidenceRefs, nextAction, revision) {
		return {checkpointId: checkpointId, evidenceRefs: evidenceRefs, nextAction: nextAction, revision: revision, summary: summary};
	});
var $elm$json$Json$Decode$map5 = _Json_map5;
var $author$project$Codec$decodeCheckpoint = A6(
	$elm$json$Json$Decode$map5,
	$author$project$Domain$Checkpoint,
	A2($elm$json$Json$Decode$field, 'checkpointId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'summary', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'evidenceRefs', $author$project$Codec$decodeStringList),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'nextAction', $elm$json$Json$Decode$string)),
	A2($elm$json$Json$Decode$field, 'revision', $elm$json$Json$Decode$int));
var $author$project$Codec$decodeItemBody = A9(
	$elm$json$Json$Decode$map8,
	$author$project$Codec$ItemBody,
	A2($elm$json$Json$Decode$field, 'blockers', $author$project$Codec$decodeStringList),
	A2($elm$json$Json$Decode$field, 'evidenceRefs', $author$project$Codec$decodeStringList),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'checkpoint', $author$project$Codec$decodeCheckpoint)),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'nextAction', $elm$json$Json$Decode$string)),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'verificationCondition', $elm$json$Json$Decode$string)),
	$elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				$elm$json$Json$Decode$maybe(
				A2($elm$json$Json$Decode$field, 'pendingRequestRevision', $elm$json$Json$Decode$int)),
				$elm$json$Json$Decode$succeed($elm$core$Maybe$Nothing)
			])),
	$author$project$Codec$decodeOptionalAssurance,
	$elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				A2(
				$elm$json$Json$Decode$field,
				'attestations',
				$elm$json$Json$Decode$list($author$project$Codec$decodeAttestation)),
				$elm$json$Json$Decode$succeed(_List_Nil)
			])));
var $author$project$Codec$ItemHead = F5(
	function (itemId, parentItemId, title, state, dependencies) {
		return {dependencies: dependencies, itemId: itemId, parentItemId: parentItemId, state: state, title: title};
	});
var $author$project$Codec$decodeState = A2(
	$elm$json$Json$Decode$andThen,
	function (raw) {
		switch (raw) {
			case 'pending':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Pending);
			case 'in_progress':
				return $elm$json$Json$Decode$succeed($author$project$Domain$InProgress);
			case 'blocked':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Blocked);
			case 'awaiting_verification':
				return $elm$json$Json$Decode$succeed($author$project$Domain$AwaitingVerification);
			case 'verified':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Verified);
			case 'attested':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Attested);
			case 'decomposed':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Decomposed);
			case 'withdrawn':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Withdrawn);
			default:
				var other = raw;
				return $elm$json$Json$Decode$fail('unknown work state: ' + other);
		}
	},
	$elm$json$Json$Decode$string);
var $author$project$Codec$decodeItemHead = A6(
	$elm$json$Json$Decode$map5,
	$author$project$Codec$ItemHead,
	A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'parentItemId', $elm$json$Json$Decode$string)),
	A2($elm$json$Json$Decode$field, 'title', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'state', $author$project$Codec$decodeState),
	A2($elm$json$Json$Decode$field, 'dependencies', $author$project$Codec$decodeStringList));
var $author$project$Codec$ItemTail = F7(
	function (receipts, childItemIds, withdrawalReason, yieldCount, chargedRoundIds, createdRevision, updatedRevision) {
		return {chargedRoundIds: chargedRoundIds, childItemIds: childItemIds, createdRevision: createdRevision, receipts: receipts, updatedRevision: updatedRevision, withdrawalReason: withdrawalReason, yieldCount: yieldCount};
	});
var $author$project$Domain$Receipt = F7(
	function (receiptId, itemId, source, verdict, revision, conditionId, requestRevision) {
		return {conditionId: conditionId, itemId: itemId, receiptId: receiptId, requestRevision: requestRevision, revision: revision, source: source, verdict: verdict};
	});
var $author$project$Codec$decodeReceipt = A8(
	$elm$json$Json$Decode$map7,
	$author$project$Domain$Receipt,
	A2($elm$json$Json$Decode$field, 'receiptId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'source', $author$project$Codec$decodeSource),
	A2($elm$json$Json$Decode$field, 'verdict', $author$project$Codec$decodeVerdict),
	A2($elm$json$Json$Decode$field, 'revision', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'conditionId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'requestRevision', $elm$json$Json$Decode$int));
var $author$project$Codec$decodeItemTail = A8(
	$elm$json$Json$Decode$map7,
	$author$project$Codec$ItemTail,
	A2(
		$elm$json$Json$Decode$field,
		'receipts',
		$elm$json$Json$Decode$list($author$project$Codec$decodeReceipt)),
	A2($elm$json$Json$Decode$field, 'childItemIds', $author$project$Codec$decodeStringList),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'withdrawalReason', $elm$json$Json$Decode$string)),
	A2($elm$json$Json$Decode$field, 'yieldCount', $elm$json$Json$Decode$int),
	$elm$json$Json$Decode$oneOf(
		_List_fromArray(
			[
				A2($elm$json$Json$Decode$field, 'chargedRoundIds', $author$project$Codec$decodeStringList),
				$elm$json$Json$Decode$succeed(_List_Nil)
			])),
	A2($elm$json$Json$Decode$field, 'createdRevision', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'updatedRevision', $elm$json$Json$Decode$int));
var $author$project$Codec$decodeItem = A4($elm$json$Json$Decode$map3, $author$project$Codec$assembleItem, $author$project$Codec$decodeItemHead, $author$project$Codec$decodeItemBody, $author$project$Codec$decodeItemTail);
var $author$project$Domain$ParentAuthority = F2(
	function (objective, completionCondition) {
		return {completionCondition: completionCondition, objective: objective};
	});
var $author$project$Codec$decodeParent = A3(
	$elm$json$Json$Decode$map2,
	$author$project$Domain$ParentAuthority,
	A2($elm$json$Json$Decode$field, 'objective', $elm$json$Json$Decode$string),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'completionCondition', $elm$json$Json$Decode$string)));
var $author$project$Domain$Quantum = F2(
	function (roundsUsed, roundLimit) {
		return {roundLimit: roundLimit, roundsUsed: roundsUsed};
	});
var $author$project$Codec$decodeQuantum = A3(
	$elm$json$Json$Decode$map2,
	$author$project$Domain$Quantum,
	A2($elm$json$Json$Decode$field, 'roundsUsed', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'roundLimit', $elm$json$Json$Decode$int));
var $author$project$Codec$decodeModelBody = A5(
	$elm$json$Json$Decode$map4,
	$author$project$Codec$ModelBody,
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'parent', $author$project$Codec$decodeParent)),
	A2(
		$elm$json$Json$Decode$field,
		'items',
		$elm$json$Json$Decode$list($author$project$Codec$decodeItem)),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'activeItemId', $elm$json$Json$Decode$string)),
	A2($elm$json$Json$Decode$field, 'quantum', $author$project$Codec$decodeQuantum));
var $author$project$Codec$ModelHead = F5(
	function (schemaVersion, sessionId, taskId, revision, status) {
		return {revision: revision, schemaVersion: schemaVersion, sessionId: sessionId, status: status, taskId: taskId};
	});
var $author$project$Domain$DispositionPartial = function (a) {
	return {$: 'DispositionPartial', a: a};
};
var $author$project$Domain$DispositionScopeWithdrawn = function (a) {
	return {$: 'DispositionScopeWithdrawn', a: a};
};
var $author$project$Codec$terminalDispositionFrom = F2(
	function (disposition, reason) {
		switch (disposition) {
			case 'cancelled':
				return $author$project$Domain$DispositionCancelled(reason);
			case 'partial':
				return $author$project$Domain$DispositionPartial(reason);
			case 'scope_withdrawn':
				return $author$project$Domain$DispositionScopeWithdrawn(reason);
			default:
				return $author$project$Domain$DispositionCompleted(reason);
		}
	});
var $author$project$Codec$decodeStatus = A2(
	$elm$json$Json$Decode$andThen,
	function (kind) {
		switch (kind) {
			case 'uninitialized':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Uninitialized);
			case 'initialized':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Initialized);
			case 'terminal':
				return A3(
					$elm$json$Json$Decode$map2,
					F2(
						function (disposition, reason) {
							return $author$project$Domain$Terminal(
								A2($author$project$Codec$terminalDispositionFrom, disposition, reason));
						}),
					A2($elm$json$Json$Decode$field, 'disposition', $elm$json$Json$Decode$string),
					A2($elm$json$Json$Decode$field, 'reason', $elm$json$Json$Decode$string));
			default:
				var other = kind;
				return $elm$json$Json$Decode$fail('unknown ledger status: ' + other);
		}
	},
	A2($elm$json$Json$Decode$field, 'kind', $elm$json$Json$Decode$string));
var $author$project$Codec$decodeModelHead = A6(
	$elm$json$Json$Decode$map5,
	$author$project$Codec$ModelHead,
	A2($elm$json$Json$Decode$field, 'schemaVersion', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'sessionId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'taskId', $elm$json$Json$Decode$string),
	A2($elm$json$Json$Decode$field, 'revision', $elm$json$Json$Decode$int),
	A2($elm$json$Json$Decode$field, 'status', $author$project$Codec$decodeStatus));
var $author$project$Codec$ModelTail = F4(
	function (suspended, lastTransitionId, terminalReason, completionPolicy) {
		return {completionPolicy: completionPolicy, lastTransitionId: lastTransitionId, suspended: suspended, terminalReason: terminalReason};
	});
var $author$project$Codec$decodeModelTail = A5(
	$elm$json$Json$Decode$map4,
	$author$project$Codec$ModelTail,
	A2($elm$json$Json$Decode$field, 'suspended', $elm$json$Json$Decode$bool),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'lastTransitionId', $elm$json$Json$Decode$string)),
	$elm$json$Json$Decode$maybe(
		A2($elm$json$Json$Decode$field, 'terminalReason', $elm$json$Json$Decode$string)),
	$author$project$Codec$decodeOptionalPolicy);
var $author$project$Codec$modelDecoder = A4($elm$json$Json$Decode$map3, $author$project$Codec$assembleModel, $author$project$Codec$decodeModelHead, $author$project$Codec$decodeModelBody, $author$project$Codec$decodeModelTail);
var $author$project$Codec$decoder = A2(
	$elm$json$Json$Decode$andThen,
	function (tag) {
		switch (tag) {
			case 'initialize':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$Initialize,
					A9(
						$elm$json$Json$Decode$map8,
						$author$project$Domain$InitPayload,
						A2($elm$json$Json$Decode$field, 'sessionId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'taskId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'objective', $elm$json$Json$Decode$string),
						$elm$json$Json$Decode$maybe(
							A2($elm$json$Json$Decode$field, 'completionCondition', $elm$json$Json$Decode$string)),
						$elm$json$Json$Decode$oneOf(
							_List_fromArray(
								[
									A2($elm$json$Json$Decode$field, 'roundLimit', $elm$json$Json$Decode$int),
									$elm$json$Json$Decode$succeed($author$project$Domain$initialQuantumLimit)
								])),
						$author$project$Codec$decodeItemSpecs,
						$author$project$Codec$decodeOptionalPolicy,
						$author$project$Codec$decodeRootAssurance));
			case 'restore_snapshot':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$RestoreSnapshot,
					A2($elm$json$Json$Decode$field, 'snapshot', $author$project$Codec$modelDecoder));
			case 'propose_breakdown':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$ProposeBreakdown,
					A4(
						$elm$json$Json$Decode$map3,
						$author$project$Domain$BreakdownPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'parentItemId', $elm$json$Json$Decode$string),
						$author$project$Codec$decodeItemSpecs));
			case 'decompose_item':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$DecomposeItem,
					A4(
						$elm$json$Json$Decode$map3,
						$author$project$Domain$DecomposePayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						$author$project$Codec$decodeItemSpecs));
			case 'select_item':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$SelectItem,
					A3(
						$elm$json$Json$Decode$map2,
						$author$project$Domain$SelectPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string)));
			case 'observe_progress':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$ObserveProgress,
					A5(
						$elm$json$Json$Decode$map4,
						$author$project$Domain$ObservePayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						$elm$json$Json$Decode$oneOf(
							_List_fromArray(
								[
									A2($elm$json$Json$Decode$field, 'evidenceRefs', $author$project$Codec$decodeStringList),
									$elm$json$Json$Decode$succeed(_List_Nil)
								])),
						$elm$json$Json$Decode$oneOf(
							_List_fromArray(
								[
									A2($elm$json$Json$Decode$field, 'evidenceBearing', $elm$json$Json$Decode$bool),
									$elm$json$Json$Decode$succeed(false)
								]))));
			case 'checkpoint_item':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$CheckpointItem,
					A7(
						$elm$json$Json$Decode$map6,
						$author$project$Domain$CheckpointPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'checkpointId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'summary', $elm$json$Json$Decode$string),
						$elm$json$Json$Decode$oneOf(
							_List_fromArray(
								[
									A2($elm$json$Json$Decode$field, 'evidenceRefs', $author$project$Codec$decodeStringList),
									$elm$json$Json$Decode$succeed(_List_Nil)
								])),
						$elm$json$Json$Decode$maybe(
							A2($elm$json$Json$Decode$field, 'nextAction', $elm$json$Json$Decode$string))));
			case 'yield_quantum':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$YieldQuantum,
					A4(
						$elm$json$Json$Decode$map3,
						$author$project$Domain$YieldPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						$author$project$Codec$decodeDisposition));
			case 'block_item':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$BlockItem,
					A4(
						$elm$json$Json$Decode$map3,
						$author$project$Domain$BlockPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						$elm$json$Json$Decode$oneOf(
							_List_fromArray(
								[
									A2($elm$json$Json$Decode$field, 'blockers', $author$project$Codec$decodeStringList),
									$elm$json$Json$Decode$succeed(_List_Nil)
								]))));
			case 'unblock_item':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$UnblockItem,
					A4(
						$elm$json$Json$Decode$map3,
						$author$project$Domain$UnblockPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						$elm$json$Json$Decode$oneOf(
							_List_fromArray(
								[
									A2($elm$json$Json$Decode$field, 'resolved', $author$project$Codec$decodeStringList),
									$elm$json$Json$Decode$succeed(_List_Nil)
								]))));
			case 'request_verification':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$RequestVerification,
					A3(
						$elm$json$Json$Decode$map2,
						$author$project$Domain$RequestVerificationPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string)));
			case 'consume_verification':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$ConsumeVerification,
					A8(
						$elm$json$Json$Decode$map7,
						$author$project$Domain$ConsumeVerificationPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'receiptId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'source', $author$project$Codec$decodeSource),
						A2($elm$json$Json$Decode$field, 'verdict', $author$project$Codec$decodeVerdict),
						A2($elm$json$Json$Decode$field, 'conditionId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'requestRevision', $elm$json$Json$Decode$int)));
			case 'attest_semantic_completion':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$AttestCompletion,
					A9(
						$elm$json$Json$Decode$map8,
						$author$project$Domain$AttestPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'attestationId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'conditionId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'requestRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'account', $elm$json$Json$Decode$string),
						A2(
							$elm$json$Json$Decode$field,
							'evidence',
							A3(
								$elm$json$Json$Decode$map2,
								$author$project$Domain$AttestEvidence,
								$elm$json$Json$Decode$oneOf(
									_List_fromArray(
										[
											A2($elm$json$Json$Decode$field, 'resolved', $author$project$Codec$decodeStringList),
											$elm$json$Json$Decode$succeed(_List_Nil)
										])),
								$elm$json$Json$Decode$oneOf(
									_List_fromArray(
										[
											A2($elm$json$Json$Decode$field, 'unresolved', $author$project$Codec$decodeStringList),
											$elm$json$Json$Decode$succeed(_List_Nil)
										])))),
						$elm$json$Json$Decode$oneOf(
							_List_fromArray(
								[
									A2($elm$json$Json$Decode$field, 'limitations', $author$project$Codec$decodeStringList),
									$elm$json$Json$Decode$succeed(_List_Nil)
								]))));
			case 'record_round':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$RecordRound,
					A4(
						$elm$json$Json$Decode$map3,
						$author$project$Domain$RoundPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'roundId', $elm$json$Json$Decode$string)));
			case 'withdraw_item':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$WithdrawItem,
					A4(
						$elm$json$Json$Decode$map3,
						$author$project$Domain$WithdrawPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'itemId', $elm$json$Json$Decode$string),
						A2($elm$json$Json$Decode$field, 'reason', $elm$json$Json$Decode$string)));
			case 'cancel':
				return A2(
					$elm$json$Json$Decode$map,
					$author$project$Domain$Cancel,
					A3(
						$elm$json$Json$Decode$map2,
						$author$project$Domain$CancelPayload,
						A2($elm$json$Json$Decode$field, 'expectRevision', $elm$json$Json$Decode$int),
						A2($elm$json$Json$Decode$field, 'reason', $elm$json$Json$Decode$string)));
			case 'suspend':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Suspend);
			case 'resume':
				return $elm$json$Json$Decode$succeed($author$project$Domain$Resume);
			case 'evaluate_completion':
				return $elm$json$Json$Decode$succeed($author$project$Domain$EvaluateCompletion);
			default:
				var other = tag;
				return $elm$json$Json$Decode$fail('unknown task work ledger operation: ' + other);
		}
	},
	A2($elm$json$Json$Decode$field, 'tag', $elm$json$Json$Decode$string));
var $author$project$Main$inboundEnvelope = A2(
	$elm$json$Json$Decode$andThen,
	function (tag) {
		var base = ((tag === 'initialize') || (tag === 'restore_snapshot')) ? $elm$json$Json$Decode$succeed($author$project$Domain$emptyModel) : A2($elm$json$Json$Decode$field, 'snapshot', $author$project$Codec$modelDecoder);
		return A4(
			$elm$json$Json$Decode$map3,
			$author$project$Main$Inbound,
			base,
			$author$project$Codec$decoder,
			$elm$json$Json$Decode$oneOf(
				_List_fromArray(
					[
						$elm$json$Json$Decode$maybe(
						A2($elm$json$Json$Decode$field, 'opId', $elm$json$Json$Decode$string)),
						$elm$json$Json$Decode$succeed($elm$core$Maybe$Nothing)
					])));
	},
	A2($elm$json$Json$Decode$field, 'tag', $elm$json$Json$Decode$string));
var $author$project$Main$updateMain = F2(
	function (_v0, storedModel) {
		var value = _v0.a;
		var _v1 = A2($elm$json$Json$Decode$decodeValue, $author$project$Main$inboundEnvelope, value);
		if (_v1.$ === 'Ok') {
			var envelope = _v1.a;
			var opIdField = function () {
				var _v4 = envelope.opId;
				if (_v4.$ === 'Just') {
					var opId = _v4.a;
					return _List_fromArray(
						[
							_Utils_Tuple2(
							'opId',
							$elm$json$Json$Encode$string(opId))
						]);
				} else {
					return _List_Nil;
				}
			}();
			var _v2 = A2($author$project$Transition$apply, envelope.msg, envelope.base);
			var candidate = _v2.a;
			var effect = _v2.b;
			var refusal = function () {
				if (effect.$ === 'RefuseTransition') {
					var violation = effect.a;
					return _List_fromArray(
						[
							_Utils_Tuple2(
							'refused',
							$elm$json$Json$Encode$string(
								$author$project$Codec$violationLabel(violation)))
						]);
				} else {
					return _List_Nil;
				}
			}();
			return _Utils_Tuple2(
				envelope.base,
				$author$project$Main$outbound(
					$elm$json$Json$Encode$object(
						_Utils_ap(
							_List_fromArray(
								[
									_Utils_Tuple2(
									'kind',
									$elm$json$Json$Encode$string('state')),
									_Utils_Tuple2(
									'model',
									$author$project$Codec$encodeModel(candidate)),
									_Utils_Tuple2(
									'effect',
									$author$project$Codec$encodeEffect(effect)),
									_Utils_Tuple2(
									'projection',
									$author$project$Codec$encodeProjection(candidate))
								]),
							_Utils_ap(refusal, opIdField)))));
		} else {
			var err = _v1.a;
			return _Utils_Tuple2(
				storedModel,
				$author$project$Main$outbound(
					$elm$json$Json$Encode$object(
						_List_fromArray(
							[
								_Utils_Tuple2(
								'kind',
								$elm$json$Json$Encode$string('decode_error')),
								_Utils_Tuple2(
								'error',
								$elm$json$Json$Encode$string(
									$elm$json$Json$Decode$errorToString(err)))
							]))));
		}
	});
var $elm$core$Platform$worker = _Platform_worker;
var $author$project$Main$main = $elm$core$Platform$worker(
	{init: $author$project$Main$init, subscriptions: $author$project$Main$subscriptions, update: $author$project$Main$updateMain});
_Platform_export({'Main':{'init':$author$project$Main$main($elm$json$Json$Decode$value)(0)}});}(this));