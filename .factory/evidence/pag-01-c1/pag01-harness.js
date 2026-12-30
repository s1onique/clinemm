// Dafny program pag01.correspondence-harness.dfy compiled into JavaScript
// Copyright by the contributors to the Dafny Project
// SPDX-License-Identifier: MIT

const BigNumber = require('bignumber.js');
BigNumber.config({ MODULO_MODE: BigNumber.EUCLID })
let _dafny = (function() {
  let $module = {};
  $module.areEqual = function(a, b) {
    if (typeof a === 'string' && b instanceof _dafny.Seq) {
      // Seq.equals(string) works as expected,
      // and the catch-all else block handles that direction.
      // But the opposite direction doesn't work; handle it here.
      return b.equals(a);
    } else if (typeof a === 'number' && BigNumber.isBigNumber(b)) {
      // This conditional would be correct even without the `typeof a` part,
      // but in most cases it's probably faster to short-circuit on a `typeof`
      // than to call `isBigNumber`. (But it remains to properly test this.)
      return b.isEqualTo(a);
    } else if (typeof a !== 'object' || a === null || b === null) {
      return a === b;
    } else if (BigNumber.isBigNumber(a)) {
      return a.isEqualTo(b);
    } else if (a._tname !== undefined || (Array.isArray(a) && a.constructor.name == "Array")) {
      return a === b;  // pointer equality
    } else {
      return a.equals(b);  // value-type equality
    }
  }
  $module.toString = function(a) {
    if (a === null) {
      return "null";
    } else if (typeof a === "number") {
      return a.toFixed();
    } else if (BigNumber.isBigNumber(a)) {
      return a.toFixed();
    } else if (a._tname !== undefined) {
      return a._tname;
    } else {
      return a.toString();
    }
  }
  $module.escapeCharacter = function(cp) {
    let s = String.fromCodePoint(cp.value)
    switch (s) {
      case '\n': return "\\n";
      case '\r': return "\\r";
      case '\t': return "\\t";
      case '\0': return "\\0";
      case '\'': return "\\'";
      case '\"': return "\\\"";
      case '\\': return "\\\\";
      default: return s;
    };
  }
  $module.NewObject = function() {
    return { _tname: "object" };
  }
  $module.InstanceOfTrait = function(obj, trait) {
    return obj._parentTraits !== undefined && obj._parentTraits().includes(trait);
  }
  $module.Rtd_bool = class {
    static get Default() { return false; }
  }
  $module.Rtd_char = class {
    static get Default() { return 'D'; }  // See CharType.DefaultValue in Dafny source code
  }
  $module.Rtd_codepoint = class {
    static get Default() { return new _dafny.CodePoint('D'.codePointAt(0)); }
  }
  $module.Rtd_int = class {
    static get Default() { return BigNumber(0); }
  }
  $module.Rtd_number = class {
    static get Default() { return 0; }
  }
  $module.Rtd_ref = class {
    static get Default() { return null; }
  }
  $module.Rtd_array = class {
    static get Default() { return []; }
  }
  $module.ZERO = new BigNumber(0);
  $module.ONE = new BigNumber(1);
  $module.NUMBER_LIMIT = new BigNumber(0x20).multipliedBy(0x1000000000000);  // 2^53
  $module.Tuple = class Tuple extends Array {
    constructor(...elems) {
      super(...elems);
    }
    toString() {
      return "(" + arrayElementsToString(this) + ")";
    }
    equals(other) {
      if (this === other) {
        return true;
      }
      for (let i = 0; i < this.length; i++) {
        if (!_dafny.areEqual(this[i], other[i])) {
          return false;
        }
      }
      return true;
    }
    static Default(...values) {
      return Tuple.of(...values);
    }
    static Rtd(...rtdArgs) {
      return {
        Default: Tuple.from(rtdArgs, rtd => rtd.Default)
      };
    }
  }
  $module.Set = class Set extends Array {
    constructor() {
      super();
    }
    static get Default() {
      return Set.Empty;
    }
    toString() {
      return "{" + arrayElementsToString(this) + "}";
    }
    static get Empty() {
      if (this._empty === undefined) {
        this._empty = new Set();
      }
      return this._empty;
    }
    static fromElements(...elmts) {
      let s = new Set();
      for (let k of elmts) {
        s.add(k);
      }
      return s;
    }
    contains(k) {
      for (let i = 0; i < this.length; i++) {
        if (_dafny.areEqual(this[i], k)) {
          return true;
        }
      }
      return false;
    }
    add(k) {  // mutates the Set; use only during construction
      if (!this.contains(k)) {
        this.push(k);
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.length !== other.length) {
        return false;
      }
      for (let e of this) {
        if (!other.contains(e)) {
          return false;
        }
      }
      return true;
    }
    get Elements() {
      return this;
    }
    Union(that) {
      if (this.length === 0) {
        return that;
      } else if (that.length === 0) {
        return this;
      } else {
        let s = Set.of(...this);
        for (let k of that) {
          s.add(k);
        }
        return s;
      }
    }
    Intersect(that) {
      if (this.length === 0) {
        return this;
      } else if (that.length === 0) {
        return that;
      } else {
        let s = new Set();
        for (let k of this) {
          if (that.contains(k)) {
            s.push(k);
          }
        }
        return s;
      }
    }
    Difference(that) {
      if (this.length == 0 || that.length == 0) {
        return this;
      } else {
        let s = new Set();
        for (let k of this) {
          if (!that.contains(k)) {
            s.push(k);
          }
        }
        return s;
      }
    }
    IsDisjointFrom(that) {
      for (let k of this) {
        if (that.contains(k)) {
          return false;
        }
      }
      return true;
    }
    IsSubsetOf(that) {
      if (that.length < this.length) {
        return false;
      }
      for (let k of this) {
        if (!that.contains(k)) {
          return false;
        }
      }
      return true;
    }
    IsProperSubsetOf(that) {
      if (that.length <= this.length) {
        return false;
      }
      for (let k of this) {
        if (!that.contains(k)) {
          return false;
        }
      }
      return true;
    }
    get AllSubsets() {
      return this.AllSubsets_();
    }
    *AllSubsets_() {
      // Start by putting all set elements into a list, but don't include null
      let elmts = Array.of(...this);
      let n = elmts.length;
      let which = new Array(n);
      which.fill(false);
      let a = [];
      while (true) {
        yield Set.of(...a);
        // "add 1" to "which", as if doing a carry chain.  For every digit changed, change the membership of the corresponding element in "a".
        let i = 0;
        for (; i < n && which[i]; i++) {
          which[i] = false;
          // remove elmts[i] from a
          for (let j = 0; j < a.length; j++) {
            if (_dafny.areEqual(a[j], elmts[i])) {
              // move the last element of a into slot j
              a[j] = a[-1];
              a.pop();
              break;
            }
          }
        }
        if (i === n) {
          // we have cycled through all the subsets
          break;
        }
        which[i] = true;
        a.push(elmts[i]);
      }
    }
  }
  $module.MultiSet = class MultiSet extends Array {
    constructor() {
      super();
    }
    static get Default() {
      return MultiSet.Empty;
    }
    toString() {
      let s = "multiset{";
      let sep = "";
      for (let e of this) {
        let [k, n] = e;
        let ks = _dafny.toString(k);
        while (!n.isZero()) {
          n = n.minus(1);
          s += sep + ks;
          sep = ", ";
        }
      }
      s += "}";
      return s;
    }
    static get Empty() {
      if (this._empty === undefined) {
        this._empty = new MultiSet();
      }
      return this._empty;
    }
    static fromElements(...elmts) {
      let s = new MultiSet();
      for (let e of elmts) {
        s.add(e, _dafny.ONE);
      }
      return s;
    }
    static FromArray(arr) {
      let s = new MultiSet();
      for (let e of arr) {
        s.add(e, _dafny.ONE);
      }
      return s;
    }
    cardinality() {
      let c = _dafny.ZERO;
      for (let e of this) {
        let [k, n] = e;
        c = c.plus(n);
      }
      return c;
    }
    clone() {
      let s = new MultiSet();
      for (let e of this) {
        let [k, n] = e;
        s.push([k, n]);  // make sure to create a new array [k, n] here
      }
      return s;
    }
    findIndex(k) {
      for (let i = 0; i < this.length; i++) {
        if (_dafny.areEqual(this[i][0], k)) {
          return i;
        }
      }
      return this.length;
    }
    get(k) {
      let i = this.findIndex(k);
      if (i === this.length) {
        return _dafny.ZERO;
      } else {
        return this[i][1];
      }
    }
    contains(k) {
      return !this.get(k).isZero();
    }
    add(k, n) {
      let i = this.findIndex(k);
      if (i === this.length) {
        this.push([k, n]);
      } else {
        let m = this[i][1];
        this[i] = [k, m.plus(n)];
      }
    }
    update(k, n) {
      let i = this.findIndex(k);
      if (i < this.length && this[i][1].isEqualTo(n)) {
        return this;
      } else if (i === this.length && n.isZero()) {
        return this;
      } else if (i === this.length) {
        let m = this.slice();
        m.push([k, n]);
        return m;
      } else {
        let m = this.slice();
        m[i] = [k, n];
        return m;
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      }
      for (let e of this) {
        let [k, n] = e;
        let m = other.get(k);
        if (!n.isEqualTo(m)) {
          return false;
        }
      }
      return this.cardinality().isEqualTo(other.cardinality());
    }
    get Elements() {
      return this.Elements_();
    }
    *Elements_() {
      for (let i = 0; i < this.length; i++) {
        let [k, n] = this[i];
        while (!n.isZero()) {
          yield k;
          n = n.minus(1);
        }
      }
    }
    get UniqueElements() {
      return this.UniqueElements_();
    }
    *UniqueElements_() {
      for (let e of this) {
        let [k, n] = e;
        if (!n.isZero()) {
          yield k;
        }
      }
    }
    Union(that) {
      if (this.length === 0) {
        return that;
      } else if (that.length === 0) {
        return this;
      } else {
        let s = this.clone();
        for (let e of that) {
          let [k, n] = e;
          s.add(k, n);
        }
        return s;
      }
    }
    Intersect(that) {
      if (this.length === 0) {
        return this;
      } else if (that.length === 0) {
        return that;
      } else {
        let s = new MultiSet();
        for (let e of this) {
          let [k, n] = e;
          let m = that.get(k);
          if (!m.isZero()) {
            s.push([k, m.isLessThan(n) ? m : n]);
          }
        }
        return s;
      }
    }
    Difference(that) {
      if (this.length === 0 || that.length === 0) {
        return this;
      } else {
        let s = new MultiSet();
        for (let e of this) {
          let [k, n] = e;
          let d = n.minus(that.get(k));
          if (d.isGreaterThan(0)) {
            s.push([k, d]);
          }
        }
        return s;
      }
    }
    IsDisjointFrom(that) {
      let intersection = this.Intersect(that);
      return intersection.cardinality().isZero();
    }
    IsSubsetOf(that) {
      for (let e of this) {
        let [k, n] = e;
        let m = that.get(k);
        if (!n.isLessThanOrEqualTo(m)) {
          return false;
        }
      }
      return true;
    }
    IsProperSubsetOf(that) {
      return this.IsSubsetOf(that) && this.cardinality().isLessThan(that.cardinality());
    }
  }
  $module.CodePoint = class CodePoint {
    constructor(value) {
      this.value = value
    }
    equals(other) {
      if (this === other) {
        return true;
      }
      return this.value === other.value
    }
    isLessThan(other) {
      return this.value < other.value
    }
    isLessThanOrEqual(other) {
      return this.value <= other.value
    }
    toString() {
      return "'" + $module.escapeCharacter(this) + "'";
    }
    static isCodePoint(i) {
      return (
        (_dafny.ZERO.isLessThanOrEqualTo(i) && i.isLessThan(new BigNumber(0xD800))) ||
        (new BigNumber(0xE000).isLessThanOrEqualTo(i) && i.isLessThan(new BigNumber(0x11_0000))))
    }
  }
  $module.Seq = class Seq extends Array {
    constructor(...elems) {
      super(...elems);
    }
    static get Default() {
      return Seq.of();
    }
    static Create(n, init) {
      return Seq.from({length: n}, (_, i) => init(new BigNumber(i)));
    }
    static UnicodeFromString(s) {
      return new Seq(...([...s].map(c => new _dafny.CodePoint(c.codePointAt(0)))))
    }
    toString() {
      return "[" + arrayElementsToString(this) + "]";
    }
    toVerbatimString(asLiteral) {
      if (asLiteral) {
        return '"' + this.map(c => _dafny.escapeCharacter(c)).join("") + '"';
      } else {
        return this.map(c => String.fromCodePoint(c.value)).join("");
      }
    }
    static update(s, i, v) {
      if (typeof s === "string") {
        let p = s.slice(0, i);
        let q = s.slice(i.toNumber() + 1);
        return p.concat(v, q);
      } else {
        let t = s.slice();
        t[i] = v;
        return t;
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.length !== other.length) {
        return false;
      }
      for (let i = 0; i < this.length; i++) {
        if (!_dafny.areEqual(this[i], other[i])) {
          return false;
        }
      }
      return true;
    }
    static contains(s, k) {
      if (typeof s === "string") {
        return s.includes(k);
      } else {
        for (let x of s) {
          if (_dafny.areEqual(x, k)) {
            return true;
          }
        }
        return false;
      }
    }
    get Elements() {
      return this;
    }
    get UniqueElements() {
      return _dafny.Set.fromElements(...this);
    }
    static Concat(a, b) {
      if (typeof a === "string" || typeof b === "string") {
        // string concatenation, so make sure both operands are strings before concatenating
        if (typeof a !== "string") {
          // a must be a Seq
          a = a.join("");
        }
        if (typeof b !== "string") {
          // b must be a Seq
          b = b.join("");
        }
        return a + b;
      } else {
        // ordinary concatenation
        let r = Seq.of(...a);
        r.push(...b);
        return r;
      }
    }
    static JoinIfPossible(x) {
      try { return x.join(""); } catch(_error) { return x; }
    }
    static IsPrefixOf(a, b) {
      if (b.length < a.length) {
        return false;
      }
      for (let i = 0; i < a.length; i++) {
        if (!_dafny.areEqual(a[i], b[i])) {
          return false;
        }
      }
      return true;
    }
    static IsProperPrefixOf(a, b) {
      if (b.length <= a.length) {
        return false;
      }
      for (let i = 0; i < a.length; i++) {
        if (!_dafny.areEqual(a[i], b[i])) {
          return false;
        }
      }
      return true;
    }
  }
  $module.Map = class Map extends Array {
    constructor() {
      super();
    }
    static get Default() {
      return Map.of();
    }
    toString() {
      return "map[" + this.map(maplet => _dafny.toString(maplet[0]) + " := " + _dafny.toString(maplet[1])).join(", ") + "]";
    }
    static get Empty() {
      if (this._empty === undefined) {
        this._empty = new Map();
      }
      return this._empty;
    }
    findIndex(k) {
      for (let i = 0; i < this.length; i++) {
        if (_dafny.areEqual(this[i][0], k)) {
          return i;
        }
      }
      return this.length;
    }
    get(k) {
      let i = this.findIndex(k);
      if (i === this.length) {
        return undefined;
      } else {
        return this[i][1];
      }
    }
    contains(k) {
      return this.findIndex(k) < this.length;
    }
    update(k, v) {
      let m = this.slice();
      m.updateUnsafe(k, v);
      return m;
    }
    // Similar to update, but make the modification in-place.
    // Meant to be used in the map constructor.
    updateUnsafe(k, v) {
      let m = this;
      let i = m.findIndex(k);
      m[i] = [k, v];
      return m;
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.length !== other.length) {
        return false;
      }
      for (let e of this) {
        let [k, v] = e;
        let w = other.get(k);
        if (w === undefined || !_dafny.areEqual(v, w)) {
          return false;
        }
      }
      return true;
    }
    get Keys() {
      let s = new _dafny.Set();
      for (let e of this) {
        let [k, v] = e;
        s.push(k);
      }
      return s;
    }
    get Values() {
      let s = new _dafny.Set();
      for (let e of this) {
        let [k, v] = e;
        s.add(v);
      }
      return s;
    }
    get Items() {
      let s = new _dafny.Set();
      for (let e of this) {
        let [k, v] = e;
        s.push(_dafny.Tuple.of(k, v));
      }
      return s;
    }
    Merge(that) {
      let m = that.slice();
      for (let e of this) {
        let [k, v] = e;
        let i = m.findIndex(k);
        if (i == m.length) {
          m[i] = [k, v];
        }
      }
      return m;
    }
    Subtract(keys) {
      if (this.length === 0 || keys.length === 0) {
        return this;
      }
      let m = new Map();
      for (let e of this) {
        let [k, v] = e;
        if (!keys.contains(k)) {
          m[m.length] = e;
        }
      }
      return m;
    }
  }
  $module.newArray = function(initValue, ...dims) {
    return { dims: dims, elmts: buildArray(initValue, ...dims) };
  }
  $module.BigOrdinal = class BigOrdinal {
    static get Default() {
      return _dafny.ZERO;
    }
    static IsLimit(ord) {
      return ord.isZero();
    }
    static IsSucc(ord) {
      return ord.isGreaterThan(0);
    }
    static Offset(ord) {
      return ord;
    }
    static IsNat(ord) {
      return true;  // at run time, every ORDINAL is a natural number
    }
  }
  $module.BigRational = class BigRational {
    static get ZERO() {
      if (this._zero === undefined) {
        this._zero = new BigRational(_dafny.ZERO);
      }
      return this._zero;
    }
    constructor (n, d) {
      // requires d === undefined || 1 <= d
      this.num = n;
      this.den = d === undefined ? _dafny.ONE : d;
      // invariant 1 <= den || (num == 0 && den == 0)
    }
    static get Default() {
      return _dafny.BigRational.ZERO;
    }
    // We need to deal with the special case `num == 0 && den == 0`, because
    // that's what C#'s default struct constructor will produce for BigRational. :(
    // To deal with it, we ignore `den` when `num` is 0.
    toString() {
      if (this.num.isZero() || this.den.isEqualTo(1)) {
        return this.num.toFixed() + ".0";
      }
      let answer = this.dividesAPowerOf10(this.den);
      if (answer !== undefined) {
        let n = this.num.multipliedBy(answer[0]);
        let log10 = answer[1];
        let sign, digits;
        if (this.num.isLessThan(0)) {
          sign = "-"; digits = n.negated().toFixed();
        } else {
          sign = ""; digits = n.toFixed();
        }
        if (log10 < digits.length) {
          let digitCount = digits.length - log10;
          return sign + digits.slice(0, digitCount) + "." + digits.slice(digitCount);
        } else {
          return sign + "0." + "0".repeat(log10 - digits.length) + digits;
        }
      } else {
        return "(" + this.num.toFixed() + ".0 / " + this.den.toFixed() + ".0)";
      }
    }
    isPowerOf10(x) {
      if (x.isZero()) {
        return undefined;
      }
      let log10 = 0;
      while (true) {  // invariant: x != 0 && x * 10^log10 == old(x)
        if (x.isEqualTo(1)) {
          return log10;
        } else if (x.mod(10).isZero()) {
          log10++;
          x = x.dividedToIntegerBy(10);
        } else {
          return undefined;
        }
      }
    }
    dividesAPowerOf10(i) {
      let factor = _dafny.ONE;
      let log10 = 0;
      if (i.isLessThanOrEqualTo(_dafny.ZERO)) {
        return undefined;
      }

      // invariant: 1 <= i && i * 10^log10 == factor * old(i)
      while (i.mod(10).isZero()) {
        i = i.dividedToIntegerBy(10);
       log10++;
      }

      while (i.mod(5).isZero()) {
        i = i.dividedToIntegerBy(5);
        factor = factor.multipliedBy(2);
        log10++;
      }
      while (i.mod(2).isZero()) {
        i = i.dividedToIntegerBy(2);
        factor = factor.multipliedBy(5);
        log10++;
      }

      if (i.isEqualTo(_dafny.ONE)) {
        return [factor, log10];
      } else {
        return undefined;
      }
    }
    toBigNumber() {
      if (this.num.isZero() || this.den.isEqualTo(1)) {
        return this.num;
      } else if (this.num.isGreaterThan(0)) {
        return this.num.dividedToIntegerBy(this.den);
      } else {
        return this.num.minus(this.den).plus(1).dividedToIntegerBy(this.den);
      }
    }
    isInteger() {
      return this.equals(new _dafny.BigRational(this.toBigNumber(), _dafny.ONE));
    }
    // Returns values such that aa/dd == a and bb/dd == b.
    normalize(b) {
      let a = this;
      let aa, bb, dd;
      if (a.num.isZero()) {
        aa = a.num;
        bb = b.num;
        dd = b.den;
      } else if (b.num.isZero()) {
        aa = a.num;
        dd = a.den;
        bb = b.num;
      } else {
        let gcd = BigNumberGcd(a.den, b.den);
        let xx = a.den.dividedToIntegerBy(gcd);
        let yy = b.den.dividedToIntegerBy(gcd);
        // We now have a == a.num / (xx * gcd) and b == b.num / (yy * gcd).
        aa = a.num.multipliedBy(yy);
        bb = b.num.multipliedBy(xx);
        dd = a.den.multipliedBy(yy);
      }
      return [aa, bb, dd];
    }
    compareTo(that) {
      // simple things first
      let asign = this.num.isZero() ? 0 : this.num.isLessThan(0) ? -1 : 1;
      let bsign = that.num.isZero() ? 0 : that.num.isLessThan(0) ? -1 : 1;
      if (asign < 0 && 0 <= bsign) {
        return -1;
      } else if (asign <= 0 && 0 < bsign) {
        return -1;
      } else if (bsign < 0 && 0 <= asign) {
        return 1;
      } else if (bsign <= 0 && 0 < asign) {
        return 1;
      }
      let [aa, bb, dd] = this.normalize(that);
      if (aa.isLessThan(bb)) {
        return -1;
      } else if (aa.isEqualTo(bb)){
        return 0;
      } else {
        return 1;
      }
    }
    equals(that) {
      return this.compareTo(that) === 0;
    }
    isLessThan(that) {
      return this.compareTo(that) < 0;
    }
    isAtMost(that) {
      return this.compareTo(that) <= 0;
    }
    plus(b) {
      let [aa, bb, dd] = this.normalize(b);
      return new BigRational(aa.plus(bb), dd);
    }
    minus(b) {
      let [aa, bb, dd] = this.normalize(b);
      return new BigRational(aa.minus(bb), dd);
    }
    negated() {
      return new BigRational(this.num.negated(), this.den);
    }
    multipliedBy(b) {
      return new BigRational(this.num.multipliedBy(b.num), this.den.multipliedBy(b.den));
    }
    dividedBy(b) {
      let a = this;
      // Compute the reciprocal of b
      let bReciprocal;
      if (b.num.isGreaterThan(0)) {
        bReciprocal = new BigRational(b.den, b.num);
      } else {
        // this is the case b.num < 0
        bReciprocal = new BigRational(b.den.negated(), b.num.negated());
      }
      return a.multipliedBy(bReciprocal);
    }
  }
  $module.EuclideanDivisionNumber = function(a, b) {
    if (0 <= a) {
      if (0 <= b) {
        // +a +b: a/b
        return Math.floor(a / b);
      } else {
        // +a -b: -(a/(-b))
        return -Math.floor(a / -b);
      }
    } else {
      if (0 <= b) {
        // -a +b: -((-a-1)/b) - 1
        return -Math.floor((-a-1) / b) - 1;
      } else {
        // -a -b: ((-a-1)/(-b)) + 1
        return Math.floor((-a-1) / -b) + 1;
      }
    }
  }
  $module.EuclideanDivision = function(a, b) {
    if (a.isGreaterThanOrEqualTo(0)) {
      if (b.isGreaterThanOrEqualTo(0)) {
        // +a +b: a/b
        return a.dividedToIntegerBy(b);
      } else {
        // +a -b: -(a/(-b))
        return a.dividedToIntegerBy(b.negated()).negated();
      }
    } else {
      if (b.isGreaterThanOrEqualTo(0)) {
        // -a +b: -((-a-1)/b) - 1
        return a.negated().minus(1).dividedToIntegerBy(b).negated().minus(1);
      } else {
        // -a -b: ((-a-1)/(-b)) + 1
        return a.negated().minus(1).dividedToIntegerBy(b.negated()).plus(1);
      }
    }
  }
  $module.EuclideanModuloNumber = function(a, b) {
    let bp = Math.abs(b);
    if (0 <= a) {
      // +a: a % bp
      return a % bp;
    } else {
      // c = ((-a) % bp)
      // -a: bp - c if c > 0
      // -a: 0 if c == 0
      let c = (-a) % bp;
      return c === 0 ? c : bp - c;
    }
  }
  $module.ShiftLeft = function(b, n) {
    return b.multipliedBy(new BigNumber(2).exponentiatedBy(n));
  }
  $module.ShiftRight = function(b, n) {
    return b.dividedToIntegerBy(new BigNumber(2).exponentiatedBy(n));
  }
  $module.RotateLeft = function(b, n, w) {  // truncate(b << n) | (b >> (w - n))
    let x = _dafny.ShiftLeft(b, n).mod(new BigNumber(2).exponentiatedBy(w));
    let y = _dafny.ShiftRight(b, w - n);
    return x.plus(y);
  }
  $module.RotateRight = function(b, n, w) {  // (b >> n) | truncate(b << (w - n))
    let x = _dafny.ShiftRight(b, n);
    let y = _dafny.ShiftLeft(b, w - n).mod(new BigNumber(2).exponentiatedBy(w));;
    return x.plus(y);
  }
  $module.BitwiseAnd = function(a, b) {
    let r = _dafny.ZERO;
    const m = _dafny.NUMBER_LIMIT;  // 2^53
    let h = _dafny.ONE;
    while (!a.isZero() && !b.isZero()) {
      let a0 = a.mod(m);
      let b0 = b.mod(m);
      r = r.plus(h.multipliedBy(a0 & b0));
      a = a.dividedToIntegerBy(m);
      b = b.dividedToIntegerBy(m);
      h = h.multipliedBy(m);
    }
    return r;
  }
  $module.BitwiseOr = function(a, b) {
    let r = _dafny.ZERO;
    const m = _dafny.NUMBER_LIMIT;  // 2^53
    let h = _dafny.ONE;
    while (!a.isZero() && !b.isZero()) {
      let a0 = a.mod(m);
      let b0 = b.mod(m);
      r = r.plus(h.multipliedBy(a0 | b0));
      a = a.dividedToIntegerBy(m);
      b = b.dividedToIntegerBy(m);
      h = h.multipliedBy(m);
    }
    r = r.plus(h.multipliedBy(a | b));
    return r;
  }
  $module.BitwiseXor = function(a, b) {
    let r = _dafny.ZERO;
    const m = _dafny.NUMBER_LIMIT;  // 2^53
    let h = _dafny.ONE;
    while (!a.isZero() && !b.isZero()) {
      let a0 = a.mod(m);
      let b0 = b.mod(m);
      r = r.plus(h.multipliedBy(a0 ^ b0));
      a = a.dividedToIntegerBy(m);
      b = b.dividedToIntegerBy(m);
      h = h.multipliedBy(m);
    }
    r = r.plus(h.multipliedBy(a | b));
    return r;
  }
  $module.BitwiseNot = function(a, bits) {
    let r = _dafny.ZERO;
    let h = _dafny.ONE;
    for (let i = 0; i < bits; i++) {
      let bit = a.mod(2);
      if (bit.isZero()) {
        r = r.plus(h);
      }
      a = a.dividedToIntegerBy(2);
      h = h.multipliedBy(2);
    }
    return r;
  }
  $module.Quantifier = function(vals, frall, pred) {
    for (let u of vals) {
      if (pred(u) !== frall) { return !frall; }
    }
    return frall;
  }
  $module.PlusChar = function(a, b) {
    return String.fromCharCode(a.charCodeAt(0) + b.charCodeAt(0));
  }
  $module.UnicodePlusChar = function(a, b) {
    return new _dafny.CodePoint(a.value + b.value);
  }
  $module.MinusChar = function(a, b) {
    return String.fromCharCode(a.charCodeAt(0) - b.charCodeAt(0));
  }
  $module.UnicodeMinusChar = function(a, b) {
    return new _dafny.CodePoint(a.value - b.value);
  }
  $module.AllBooleans = function*() {
    yield false;
    yield true;
  }
  $module.AllChars = function*() {
    for (let i = 0; i < 0x10000; i++) {
      yield String.fromCharCode(i);
    }
  }
  $module.AllUnicodeChars = function*() {
    for (let i = 0; i < 0xD800; i++) {
      yield new _dafny.CodePoint(i);
    }
    for (let i = 0xE0000; i < 0x110000; i++) {
      yield new _dafny.CodePoint(i);
    }
  }
  $module.AllIntegers = function*() {
    yield _dafny.ZERO;
    for (let j = _dafny.ONE;; j = j.plus(1)) {
      yield j;
      yield j.negated();
    }
  }
  $module.IntegerRange = function*(lo, hi) {
    if (lo === null) {
      while (true) {
        hi = hi.minus(1);
        yield hi;
      }
    } else if (hi === null) {
      while (true) {
        yield lo;
        lo = lo.plus(1);
      }
    } else {
      while (lo.isLessThan(hi)) {
        yield lo;
        lo = lo.plus(1);
      }
    }
  }
  $module.SingleValue = function*(v) {
    yield v;
  }
  $module.HaltException = class HaltException extends Error {
    constructor(message) {
      super(message)
    }
  }
  $module.HandleHaltExceptions = function(f) {
    try {
      f()
    } catch (e) {
      if (e instanceof _dafny.HaltException) {
        process.stdout.write("[Program halted] " + e.message + "\n")
        process.exitCode = 1
      } else {
        throw e
      }
    }
  }
  $module.FromMainArguments = function(args) {
    var a = [...args];
    a.splice(0, 2, args[0] + " " + args[1]);
    return a;
  }
  $module.UnicodeFromMainArguments = function(args) {
    return $module.FromMainArguments(args).map(_dafny.Seq.UnicodeFromString);
  }
  return $module;

  // What follows are routines private to the Dafny runtime
  function buildArray(initValue, ...dims) {
    if (dims.length === 0) {
      return initValue;
    } else {
      let a = Array(dims[0].toNumber());
      let b = Array.from(a, (x) => buildArray(initValue, ...dims.slice(1)));
      return b;
    }
  }
  function arrayElementsToString(a) {
    // like `a.join(", ")`, but calling _dafny.toString(x) on every element x instead of x.toString()
    let s = "";
    let sep = "";
    for (let x of a) {
      s += sep + _dafny.toString(x);
      sep = ", ";
    }
    return s;
  }
  function BigNumberGcd(a, b){  // gcd of two non-negative BigNumber's
    while (true) {
      if (a.isZero()) {
        return b;
      } else if (b.isZero()) {
        return a;
      }
      if (a.isLessThan(b)) {
        b = b.modulo(a);
      } else {
        a = a.modulo(b);
      }
    }
  }
})();
// Dafny program systemModulePopulator.dfy compiled into JavaScript
let _System = (function() {
  let $module = {};

  $module.nat = class nat {
    constructor () {
    }
    static get Default() {
      return _dafny.ZERO;
    }
    static _Is(__source) {
      let _0_x = (__source);
      return (_dafny.ZERO).isLessThanOrEqualTo(_0_x);
    }
  };

  return $module;
})(); // end of module _System
let Pag01PromptWorkScopeAdmission = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Pag01PromptWorkScopeAdmission._default";
    }
    _parentTraits() {
      return [];
    }
    static NoEffects() {
      return Pag01PromptWorkScopeAdmission.Effects.create_Effects(false, false, false);
    };
    static AllEffects() {
      return Pag01PromptWorkScopeAdmission.Effects.create_Effects(true, true, true);
    };
    static IsReject(v) {
      return (_dafny.areEqual(v, Pag01PromptWorkScopeAdmission.Verdict.create_RejectOverscoped())) || (_dafny.areEqual(v, Pag01PromptWorkScopeAdmission.Verdict.create_RejectInvalidAct()));
    };
    static IsAdmit(v) {
      return (_dafny.areEqual(v, Pag01PromptWorkScopeAdmission.Verdict.create_AdmitIncumbent())) || (_dafny.areEqual(v, Pag01PromptWorkScopeAdmission.Verdict.create_AdmitAtomic()));
    };
    static NarrowOperation(f) {
      return ((f).dtor_gitRefAlignment) || ((f).dtor_readOnlyRecon);
    };
    static ExtraneousObligation(o) {
      return ((((o).dtor_formalQualification) || ((o).dtor_broadBuildCohort)) || ((o).dtor_mandatoryLedgerDecomposition)) || ((o).dtor_unknown);
    };
    static DecideStructured(f, o) {
      if ((f).dtor_sourceChange) {
        return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_AdmitIncumbent(), Pag01PromptWorkScopeAdmission.Reason.create_IncumbentSourceChange(), Pag01PromptWorkScopeAdmission.__default.AllEffects());
      } else if ((f).dtor_formalQualification) {
        return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_AdmitIncumbent(), Pag01PromptWorkScopeAdmission.Reason.create_IncumbentQualification(), Pag01PromptWorkScopeAdmission.__default.AllEffects());
      } else if (Pag01PromptWorkScopeAdmission.__default.NarrowOperation(f)) {
        if ((o).dtor_formalQualification) {
          return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_RejectOverscoped(), Pag01PromptWorkScopeAdmission.Reason.create_OverscopedFormalCampaign(), Pag01PromptWorkScopeAdmission.__default.NoEffects());
        } else if ((o).dtor_broadBuildCohort) {
          return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_RejectOverscoped(), Pag01PromptWorkScopeAdmission.Reason.create_OverscopedBroadBuildCohort(), Pag01PromptWorkScopeAdmission.__default.NoEffects());
        } else if ((o).dtor_mandatoryLedgerDecomposition) {
          return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_RejectOverscoped(), Pag01PromptWorkScopeAdmission.Reason.create_OverscopedMandatoryLedger(), Pag01PromptWorkScopeAdmission.__default.NoEffects());
        } else if ((o).dtor_unknown) {
          return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_RejectOverscoped(), Pag01PromptWorkScopeAdmission.Reason.create_OverscopedUnknownObligation(), Pag01PromptWorkScopeAdmission.__default.NoEffects());
        } else if ((f).dtor_gitRefAlignment) {
          return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_AdmitAtomic(), Pag01PromptWorkScopeAdmission.Reason.create_AtomicGitRefAlignment(), Pag01PromptWorkScopeAdmission.__default.AllEffects());
        } else {
          return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_AdmitAtomic(), Pag01PromptWorkScopeAdmission.Reason.create_AtomicReadOnlyRecon(), Pag01PromptWorkScopeAdmission.__default.AllEffects());
        }
      } else {
        return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_AdmitIncumbent(), Pag01PromptWorkScopeAdmission.Reason.create_IncumbentUnclassified(), Pag01PromptWorkScopeAdmission.__default.AllEffects());
      }
    };
    static Decide(lifecycle, structured, structuredEnvelope) {
      if (!_dafny.areEqual(lifecycle, Pag01PromptWorkScopeAdmission.Lifecycle.create_FreshLocal())) {
        return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_AdmitIncumbent(), Pag01PromptWorkScopeAdmission.Reason.create_IncumbentLifecycleNotFreshLocal(), Pag01PromptWorkScopeAdmission.__default.AllEffects());
      } else if (!(structuredEnvelope)) {
        return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_AdmitIncumbent(), Pag01PromptWorkScopeAdmission.Reason.create_IncumbentUnstructured(), Pag01PromptWorkScopeAdmission.__default.AllEffects());
      } else {
        let _source0 = structured;
        {
          if (_source0.is_Malformed) {
            let _0_r = (_source0).reason;
            return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.create_RejectInvalidAct(), _0_r, Pag01PromptWorkScopeAdmission.__default.NoEffects());
          }
        }
        {
          let _1_f = (_source0).facts;
          let _2_o = (_source0).obligations;
          return Pag01PromptWorkScopeAdmission.__default.DecideStructured(_1_f, _2_o);
        }
      }
    };
    static ApplyDecision(d, a) {
      return a;
    };
    static PreserveMandate(d, m) {
      return m;
    };
    static ResolveStart(applicable, binding, occurrence, digest, evaluated) {
      if (!(applicable)) {
        return Pag01PromptWorkScopeAdmission.StartResolution.create_NotApplicable();
      } else {
        let _source0 = binding;
        {
          if (_source0.is_NoBinding) {
            return Pag01PromptWorkScopeAdmission.StartResolution.create_BoundaryEvaluated(evaluated);
          }
        }
        {
          let _0_b = (_source0).b;
          if (((((_0_b).dtor_occurrence).isEqualTo(occurrence)) && (((_0_b).dtor_digest).isEqualTo(digest))) && (!((_0_b).dtor_consumed))) {
            return Pag01PromptWorkScopeAdmission.StartResolution.create_Bound((_0_b).dtor_verdict);
          } else {
            return Pag01PromptWorkScopeAdmission.StartResolution.create_BoundaryEvaluated(evaluated);
          }
        }
      }
    };
  };

  $module.Lifecycle = class Lifecycle {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_FreshLocal() {
      let $dt = new Lifecycle(0);
      return $dt;
    }
    static create_Restore() {
      let $dt = new Lifecycle(1);
      return $dt;
    }
    static create_QueuedFollowUp() {
      let $dt = new Lifecycle(2);
      return $dt;
    }
    static create_AutomaticContinuation() {
      let $dt = new Lifecycle(3);
      return $dt;
    }
    static create_OtherLifecycle() {
      let $dt = new Lifecycle(4);
      return $dt;
    }
    get is_FreshLocal() { return this.$tag === 0; }
    get is_Restore() { return this.$tag === 1; }
    get is_QueuedFollowUp() { return this.$tag === 2; }
    get is_AutomaticContinuation() { return this.$tag === 3; }
    get is_OtherLifecycle() { return this.$tag === 4; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Lifecycle.create_FreshLocal();
      yield Lifecycle.create_Restore();
      yield Lifecycle.create_QueuedFollowUp();
      yield Lifecycle.create_AutomaticContinuation();
      yield Lifecycle.create_OtherLifecycle();
    }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Lifecycle.FreshLocal";
      } else if (this.$tag === 1) {
        return "Pag01PromptWorkScopeAdmission.Lifecycle.Restore";
      } else if (this.$tag === 2) {
        return "Pag01PromptWorkScopeAdmission.Lifecycle.QueuedFollowUp";
      } else if (this.$tag === 3) {
        return "Pag01PromptWorkScopeAdmission.Lifecycle.AutomaticContinuation";
      } else if (this.$tag === 4) {
        return "Pag01PromptWorkScopeAdmission.Lifecycle.OtherLifecycle";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else if (this.$tag === 3) {
        return other.$tag === 3;
      } else if (this.$tag === 4) {
        return other.$tag === 4;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Lifecycle.create_FreshLocal();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Lifecycle.Default();
        }
      };
    }
  }

  $module.Verdict = class Verdict {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_AdmitIncumbent() {
      let $dt = new Verdict(0);
      return $dt;
    }
    static create_AdmitAtomic() {
      let $dt = new Verdict(1);
      return $dt;
    }
    static create_RejectOverscoped() {
      let $dt = new Verdict(2);
      return $dt;
    }
    static create_RejectInvalidAct() {
      let $dt = new Verdict(3);
      return $dt;
    }
    get is_AdmitIncumbent() { return this.$tag === 0; }
    get is_AdmitAtomic() { return this.$tag === 1; }
    get is_RejectOverscoped() { return this.$tag === 2; }
    get is_RejectInvalidAct() { return this.$tag === 3; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Verdict.create_AdmitIncumbent();
      yield Verdict.create_AdmitAtomic();
      yield Verdict.create_RejectOverscoped();
      yield Verdict.create_RejectInvalidAct();
    }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Verdict.AdmitIncumbent";
      } else if (this.$tag === 1) {
        return "Pag01PromptWorkScopeAdmission.Verdict.AdmitAtomic";
      } else if (this.$tag === 2) {
        return "Pag01PromptWorkScopeAdmission.Verdict.RejectOverscoped";
      } else if (this.$tag === 3) {
        return "Pag01PromptWorkScopeAdmission.Verdict.RejectInvalidAct";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else if (this.$tag === 3) {
        return other.$tag === 3;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Verdict.create_AdmitIncumbent();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Verdict.Default();
        }
      };
    }
  }

  $module.Reason = class Reason {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_IncumbentUnstructured() {
      let $dt = new Reason(0);
      return $dt;
    }
    static create_IncumbentUnclassified() {
      let $dt = new Reason(1);
      return $dt;
    }
    static create_IncumbentSourceChange() {
      let $dt = new Reason(2);
      return $dt;
    }
    static create_IncumbentQualification() {
      let $dt = new Reason(3);
      return $dt;
    }
    static create_IncumbentLifecycleNotFreshLocal() {
      let $dt = new Reason(4);
      return $dt;
    }
    static create_AtomicGitRefAlignment() {
      let $dt = new Reason(5);
      return $dt;
    }
    static create_AtomicReadOnlyRecon() {
      let $dt = new Reason(6);
      return $dt;
    }
    static create_OverscopedFormalCampaign() {
      let $dt = new Reason(7);
      return $dt;
    }
    static create_OverscopedBroadBuildCohort() {
      let $dt = new Reason(8);
      return $dt;
    }
    static create_OverscopedMandatoryLedger() {
      let $dt = new Reason(9);
      return $dt;
    }
    static create_OverscopedUnknownObligation() {
      let $dt = new Reason(10);
      return $dt;
    }
    static create_InvalidMissingPurpose() {
      let $dt = new Reason(11);
      return $dt;
    }
    static create_InvalidMissingDeltaDeclaration() {
      let $dt = new Reason(12);
      return $dt;
    }
    static create_InvalidDuplicateField() {
      let $dt = new Reason(13);
      return $dt;
    }
    static create_InvalidConflictingDeclaration() {
      let $dt = new Reason(14);
      return $dt;
    }
    static create_InvalidUnknownField() {
      let $dt = new Reason(15);
      return $dt;
    }
    static create_InvalidInvalidDisposition() {
      let $dt = new Reason(16);
      return $dt;
    }
    static create_InvalidInputTooLarge() {
      let $dt = new Reason(17);
      return $dt;
    }
    static create_InvalidMalformedObligationRow() {
      let $dt = new Reason(18);
      return $dt;
    }
    get is_IncumbentUnstructured() { return this.$tag === 0; }
    get is_IncumbentUnclassified() { return this.$tag === 1; }
    get is_IncumbentSourceChange() { return this.$tag === 2; }
    get is_IncumbentQualification() { return this.$tag === 3; }
    get is_IncumbentLifecycleNotFreshLocal() { return this.$tag === 4; }
    get is_AtomicGitRefAlignment() { return this.$tag === 5; }
    get is_AtomicReadOnlyRecon() { return this.$tag === 6; }
    get is_OverscopedFormalCampaign() { return this.$tag === 7; }
    get is_OverscopedBroadBuildCohort() { return this.$tag === 8; }
    get is_OverscopedMandatoryLedger() { return this.$tag === 9; }
    get is_OverscopedUnknownObligation() { return this.$tag === 10; }
    get is_InvalidMissingPurpose() { return this.$tag === 11; }
    get is_InvalidMissingDeltaDeclaration() { return this.$tag === 12; }
    get is_InvalidDuplicateField() { return this.$tag === 13; }
    get is_InvalidConflictingDeclaration() { return this.$tag === 14; }
    get is_InvalidUnknownField() { return this.$tag === 15; }
    get is_InvalidInvalidDisposition() { return this.$tag === 16; }
    get is_InvalidInputTooLarge() { return this.$tag === 17; }
    get is_InvalidMalformedObligationRow() { return this.$tag === 18; }
    static get AllSingletonConstructors() {
      return this.AllSingletonConstructors_();
    }
    static *AllSingletonConstructors_() {
      yield Reason.create_IncumbentUnstructured();
      yield Reason.create_IncumbentUnclassified();
      yield Reason.create_IncumbentSourceChange();
      yield Reason.create_IncumbentQualification();
      yield Reason.create_IncumbentLifecycleNotFreshLocal();
      yield Reason.create_AtomicGitRefAlignment();
      yield Reason.create_AtomicReadOnlyRecon();
      yield Reason.create_OverscopedFormalCampaign();
      yield Reason.create_OverscopedBroadBuildCohort();
      yield Reason.create_OverscopedMandatoryLedger();
      yield Reason.create_OverscopedUnknownObligation();
      yield Reason.create_InvalidMissingPurpose();
      yield Reason.create_InvalidMissingDeltaDeclaration();
      yield Reason.create_InvalidDuplicateField();
      yield Reason.create_InvalidConflictingDeclaration();
      yield Reason.create_InvalidUnknownField();
      yield Reason.create_InvalidInvalidDisposition();
      yield Reason.create_InvalidInputTooLarge();
      yield Reason.create_InvalidMalformedObligationRow();
    }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Reason.IncumbentUnstructured";
      } else if (this.$tag === 1) {
        return "Pag01PromptWorkScopeAdmission.Reason.IncumbentUnclassified";
      } else if (this.$tag === 2) {
        return "Pag01PromptWorkScopeAdmission.Reason.IncumbentSourceChange";
      } else if (this.$tag === 3) {
        return "Pag01PromptWorkScopeAdmission.Reason.IncumbentQualification";
      } else if (this.$tag === 4) {
        return "Pag01PromptWorkScopeAdmission.Reason.IncumbentLifecycleNotFreshLocal";
      } else if (this.$tag === 5) {
        return "Pag01PromptWorkScopeAdmission.Reason.AtomicGitRefAlignment";
      } else if (this.$tag === 6) {
        return "Pag01PromptWorkScopeAdmission.Reason.AtomicReadOnlyRecon";
      } else if (this.$tag === 7) {
        return "Pag01PromptWorkScopeAdmission.Reason.OverscopedFormalCampaign";
      } else if (this.$tag === 8) {
        return "Pag01PromptWorkScopeAdmission.Reason.OverscopedBroadBuildCohort";
      } else if (this.$tag === 9) {
        return "Pag01PromptWorkScopeAdmission.Reason.OverscopedMandatoryLedger";
      } else if (this.$tag === 10) {
        return "Pag01PromptWorkScopeAdmission.Reason.OverscopedUnknownObligation";
      } else if (this.$tag === 11) {
        return "Pag01PromptWorkScopeAdmission.Reason.InvalidMissingPurpose";
      } else if (this.$tag === 12) {
        return "Pag01PromptWorkScopeAdmission.Reason.InvalidMissingDeltaDeclaration";
      } else if (this.$tag === 13) {
        return "Pag01PromptWorkScopeAdmission.Reason.InvalidDuplicateField";
      } else if (this.$tag === 14) {
        return "Pag01PromptWorkScopeAdmission.Reason.InvalidConflictingDeclaration";
      } else if (this.$tag === 15) {
        return "Pag01PromptWorkScopeAdmission.Reason.InvalidUnknownField";
      } else if (this.$tag === 16) {
        return "Pag01PromptWorkScopeAdmission.Reason.InvalidInvalidDisposition";
      } else if (this.$tag === 17) {
        return "Pag01PromptWorkScopeAdmission.Reason.InvalidInputTooLarge";
      } else if (this.$tag === 18) {
        return "Pag01PromptWorkScopeAdmission.Reason.InvalidMalformedObligationRow";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1;
      } else if (this.$tag === 2) {
        return other.$tag === 2;
      } else if (this.$tag === 3) {
        return other.$tag === 3;
      } else if (this.$tag === 4) {
        return other.$tag === 4;
      } else if (this.$tag === 5) {
        return other.$tag === 5;
      } else if (this.$tag === 6) {
        return other.$tag === 6;
      } else if (this.$tag === 7) {
        return other.$tag === 7;
      } else if (this.$tag === 8) {
        return other.$tag === 8;
      } else if (this.$tag === 9) {
        return other.$tag === 9;
      } else if (this.$tag === 10) {
        return other.$tag === 10;
      } else if (this.$tag === 11) {
        return other.$tag === 11;
      } else if (this.$tag === 12) {
        return other.$tag === 12;
      } else if (this.$tag === 13) {
        return other.$tag === 13;
      } else if (this.$tag === 14) {
        return other.$tag === 14;
      } else if (this.$tag === 15) {
        return other.$tag === 15;
      } else if (this.$tag === 16) {
        return other.$tag === 16;
      } else if (this.$tag === 17) {
        return other.$tag === 17;
      } else if (this.$tag === 18) {
        return other.$tag === 18;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Reason.create_IncumbentUnstructured();
    }
    static Rtd() {
      return class {
        static get Default() {
          return Reason.Default();
        }
      };
    }
  }

  $module.Effects = class Effects {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Effects(providerTurn, twlInitialization, commandExecution) {
      let $dt = new Effects(0);
      $dt.providerTurn = providerTurn;
      $dt.twlInitialization = twlInitialization;
      $dt.commandExecution = commandExecution;
      return $dt;
    }
    get is_Effects() { return this.$tag === 0; }
    get dtor_providerTurn() { return this.providerTurn; }
    get dtor_twlInitialization() { return this.twlInitialization; }
    get dtor_commandExecution() { return this.commandExecution; }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Effects.Effects" + "(" + _dafny.toString(this.providerTurn) + ", " + _dafny.toString(this.twlInitialization) + ", " + _dafny.toString(this.commandExecution) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.providerTurn === other.providerTurn && this.twlInitialization === other.twlInitialization && this.commandExecution === other.commandExecution;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Effects.create_Effects(false, false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Effects.Default();
        }
      };
    }
  }

  $module.Decision = class Decision {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Decision(verdict, reason, effects) {
      let $dt = new Decision(0);
      $dt.verdict = verdict;
      $dt.reason = reason;
      $dt.effects = effects;
      return $dt;
    }
    get is_Decision() { return this.$tag === 0; }
    get dtor_verdict() { return this.verdict; }
    get dtor_reason() { return this.reason; }
    get dtor_effects() { return this.effects; }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Decision.Decision" + "(" + _dafny.toString(this.verdict) + ", " + _dafny.toString(this.reason) + ", " + _dafny.toString(this.effects) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.verdict, other.verdict) && _dafny.areEqual(this.reason, other.reason) && _dafny.areEqual(this.effects, other.effects);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Decision.create_Decision(Pag01PromptWorkScopeAdmission.Verdict.Default(), Pag01PromptWorkScopeAdmission.Reason.Default(), Pag01PromptWorkScopeAdmission.Effects.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Decision.Default();
        }
      };
    }
  }

  $module.Facts = class Facts {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Facts(gitRefAlignment, readOnlyRecon, sourceChange, formalQualification, unclassified) {
      let $dt = new Facts(0);
      $dt.gitRefAlignment = gitRefAlignment;
      $dt.readOnlyRecon = readOnlyRecon;
      $dt.sourceChange = sourceChange;
      $dt.formalQualification = formalQualification;
      $dt.unclassified = unclassified;
      return $dt;
    }
    get is_Facts() { return this.$tag === 0; }
    get dtor_gitRefAlignment() { return this.gitRefAlignment; }
    get dtor_readOnlyRecon() { return this.readOnlyRecon; }
    get dtor_sourceChange() { return this.sourceChange; }
    get dtor_formalQualification() { return this.formalQualification; }
    get dtor_unclassified() { return this.unclassified; }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Facts.Facts" + "(" + _dafny.toString(this.gitRefAlignment) + ", " + _dafny.toString(this.readOnlyRecon) + ", " + _dafny.toString(this.sourceChange) + ", " + _dafny.toString(this.formalQualification) + ", " + _dafny.toString(this.unclassified) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.gitRefAlignment === other.gitRefAlignment && this.readOnlyRecon === other.readOnlyRecon && this.sourceChange === other.sourceChange && this.formalQualification === other.formalQualification && this.unclassified === other.unclassified;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Facts.create_Facts(false, false, false, false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Facts.Default();
        }
      };
    }
  }

  $module.Obligations = class Obligations {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Obligations(gitIdentity, targetedExecCheck, broadBuildCohort, formalQualification, mandatoryLedgerDecomposition, unknown) {
      let $dt = new Obligations(0);
      $dt.gitIdentity = gitIdentity;
      $dt.targetedExecCheck = targetedExecCheck;
      $dt.broadBuildCohort = broadBuildCohort;
      $dt.formalQualification = formalQualification;
      $dt.mandatoryLedgerDecomposition = mandatoryLedgerDecomposition;
      $dt.unknown = unknown;
      return $dt;
    }
    get is_Obligations() { return this.$tag === 0; }
    get dtor_gitIdentity() { return this.gitIdentity; }
    get dtor_targetedExecCheck() { return this.targetedExecCheck; }
    get dtor_broadBuildCohort() { return this.broadBuildCohort; }
    get dtor_formalQualification() { return this.formalQualification; }
    get dtor_mandatoryLedgerDecomposition() { return this.mandatoryLedgerDecomposition; }
    get dtor_unknown() { return this.unknown; }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Obligations.Obligations" + "(" + _dafny.toString(this.gitIdentity) + ", " + _dafny.toString(this.targetedExecCheck) + ", " + _dafny.toString(this.broadBuildCohort) + ", " + _dafny.toString(this.formalQualification) + ", " + _dafny.toString(this.mandatoryLedgerDecomposition) + ", " + _dafny.toString(this.unknown) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && this.gitIdentity === other.gitIdentity && this.targetedExecCheck === other.targetedExecCheck && this.broadBuildCohort === other.broadBuildCohort && this.formalQualification === other.formalQualification && this.mandatoryLedgerDecomposition === other.mandatoryLedgerDecomposition && this.unknown === other.unknown;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Obligations.create_Obligations(false, false, false, false, false, false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Obligations.Default();
        }
      };
    }
  }

  $module.Structured = class Structured {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Malformed(reason) {
      let $dt = new Structured(0);
      $dt.reason = reason;
      return $dt;
    }
    static create_WellFormed(facts, obligations) {
      let $dt = new Structured(1);
      $dt.facts = facts;
      $dt.obligations = obligations;
      return $dt;
    }
    get is_Malformed() { return this.$tag === 0; }
    get is_WellFormed() { return this.$tag === 1; }
    get dtor_reason() { return this.reason; }
    get dtor_facts() { return this.facts; }
    get dtor_obligations() { return this.obligations; }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Structured.Malformed" + "(" + _dafny.toString(this.reason) + ")";
      } else if (this.$tag === 1) {
        return "Pag01PromptWorkScopeAdmission.Structured.WellFormed" + "(" + _dafny.toString(this.facts) + ", " + _dafny.toString(this.obligations) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.reason, other.reason);
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.facts, other.facts) && _dafny.areEqual(this.obligations, other.obligations);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Structured.create_Malformed(Pag01PromptWorkScopeAdmission.Reason.Default());
    }
    static Rtd() {
      return class {
        static get Default() {
          return Structured.Default();
        }
      };
    }
  }

  $module.Binding = class Binding {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_Binding(occurrence, digest, verdict, consumed) {
      let $dt = new Binding(0);
      $dt.occurrence = occurrence;
      $dt.digest = digest;
      $dt.verdict = verdict;
      $dt.consumed = consumed;
      return $dt;
    }
    get is_Binding() { return this.$tag === 0; }
    get dtor_occurrence() { return this.occurrence; }
    get dtor_digest() { return this.digest; }
    get dtor_verdict() { return this.verdict; }
    get dtor_consumed() { return this.consumed; }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.Binding.Binding" + "(" + _dafny.toString(this.occurrence) + ", " + _dafny.toString(this.digest) + ", " + _dafny.toString(this.verdict) + ", " + _dafny.toString(this.consumed) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0 && _dafny.areEqual(this.occurrence, other.occurrence) && _dafny.areEqual(this.digest, other.digest) && _dafny.areEqual(this.verdict, other.verdict) && this.consumed === other.consumed;
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.Binding.create_Binding(_dafny.ZERO, _dafny.ZERO, Pag01PromptWorkScopeAdmission.Verdict.Default(), false);
    }
    static Rtd() {
      return class {
        static get Default() {
          return Binding.Default();
        }
      };
    }
  }

  $module.OptBinding = class OptBinding {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NoBinding() {
      let $dt = new OptBinding(0);
      return $dt;
    }
    static create_SomeBinding(b) {
      let $dt = new OptBinding(1);
      $dt.b = b;
      return $dt;
    }
    get is_NoBinding() { return this.$tag === 0; }
    get is_SomeBinding() { return this.$tag === 1; }
    get dtor_b() { return this.b; }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.OptBinding.NoBinding";
      } else if (this.$tag === 1) {
        return "Pag01PromptWorkScopeAdmission.OptBinding.SomeBinding" + "(" + _dafny.toString(this.b) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.b, other.b);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.OptBinding.create_NoBinding();
    }
    static Rtd() {
      return class {
        static get Default() {
          return OptBinding.Default();
        }
      };
    }
  }

  $module.StartResolution = class StartResolution {
    constructor(tag) {
      this.$tag = tag;
    }
    static create_NotApplicable() {
      let $dt = new StartResolution(0);
      return $dt;
    }
    static create_Bound(grant) {
      let $dt = new StartResolution(1);
      $dt.grant = grant;
      return $dt;
    }
    static create_BoundaryEvaluated(v) {
      let $dt = new StartResolution(2);
      $dt.v = v;
      return $dt;
    }
    get is_NotApplicable() { return this.$tag === 0; }
    get is_Bound() { return this.$tag === 1; }
    get is_BoundaryEvaluated() { return this.$tag === 2; }
    get dtor_grant() { return this.grant; }
    get dtor_v() { return this.v; }
    toString() {
      if (this.$tag === 0) {
        return "Pag01PromptWorkScopeAdmission.StartResolution.NotApplicable";
      } else if (this.$tag === 1) {
        return "Pag01PromptWorkScopeAdmission.StartResolution.Bound" + "(" + _dafny.toString(this.grant) + ")";
      } else if (this.$tag === 2) {
        return "Pag01PromptWorkScopeAdmission.StartResolution.BoundaryEvaluated" + "(" + _dafny.toString(this.v) + ")";
      } else  {
        return "<unexpected>";
      }
    }
    equals(other) {
      if (this === other) {
        return true;
      } else if (this.$tag === 0) {
        return other.$tag === 0;
      } else if (this.$tag === 1) {
        return other.$tag === 1 && _dafny.areEqual(this.grant, other.grant);
      } else if (this.$tag === 2) {
        return other.$tag === 2 && _dafny.areEqual(this.v, other.v);
      } else  {
        return false; // unexpected
      }
    }
    static Default() {
      return Pag01PromptWorkScopeAdmission.StartResolution.create_NotApplicable();
    }
    static Rtd() {
      return class {
        static get Default() {
          return StartResolution.Default();
        }
      };
    }
  }
  return $module;
})(); // end of module Pag01PromptWorkScopeAdmission
let Pag01Harness = (function() {
  let $module = {};

  $module.__default = class __default {
    constructor () {
      this._tname = "Pag01Harness._default";
    }
    _parentTraits() {
      return [];
    }
    static BTag(b) {
      if (b) {
        return _dafny.Seq.UnicodeFromString("1");
      } else {
        return _dafny.Seq.UnicodeFromString("0");
      }
    };
    static VTag(v) {
      let _source0 = v;
      {
        if (_source0.is_AdmitIncumbent) {
          return _dafny.Seq.UnicodeFromString("ADMIT_INCUMBENT");
        }
      }
      {
        if (_source0.is_AdmitAtomic) {
          return _dafny.Seq.UnicodeFromString("ADMIT_ATOMIC");
        }
      }
      {
        if (_source0.is_RejectOverscoped) {
          return _dafny.Seq.UnicodeFromString("REJECT_OVERSCOPED");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("REJECT_INVALID_ACT");
      }
    };
    static RTag(r) {
      let _source0 = r;
      {
        if (_source0.is_IncumbentUnstructured) {
          return _dafny.Seq.UnicodeFromString("incumbent_unstructured");
        }
      }
      {
        if (_source0.is_IncumbentUnclassified) {
          return _dafny.Seq.UnicodeFromString("incumbent_unclassified");
        }
      }
      {
        if (_source0.is_IncumbentSourceChange) {
          return _dafny.Seq.UnicodeFromString("incumbent_source_change");
        }
      }
      {
        if (_source0.is_IncumbentQualification) {
          return _dafny.Seq.UnicodeFromString("incumbent_qualification");
        }
      }
      {
        if (_source0.is_IncumbentLifecycleNotFreshLocal) {
          return _dafny.Seq.UnicodeFromString("incumbent_lifecycle_not_fresh_local");
        }
      }
      {
        if (_source0.is_AtomicGitRefAlignment) {
          return _dafny.Seq.UnicodeFromString("atomic_git_ref_alignment");
        }
      }
      {
        if (_source0.is_AtomicReadOnlyRecon) {
          return _dafny.Seq.UnicodeFromString("atomic_read_only_recon");
        }
      }
      {
        if (_source0.is_OverscopedFormalCampaign) {
          return _dafny.Seq.UnicodeFromString("overscoped_formal_campaign");
        }
      }
      {
        if (_source0.is_OverscopedBroadBuildCohort) {
          return _dafny.Seq.UnicodeFromString("overscoped_broad_build_cohort");
        }
      }
      {
        if (_source0.is_OverscopedMandatoryLedger) {
          return _dafny.Seq.UnicodeFromString("overscoped_mandatory_ledger");
        }
      }
      {
        if (_source0.is_OverscopedUnknownObligation) {
          return _dafny.Seq.UnicodeFromString("overscoped_unknown_obligation");
        }
      }
      {
        if (_source0.is_InvalidMissingPurpose) {
          return _dafny.Seq.UnicodeFromString("invalid_missing_purpose");
        }
      }
      {
        if (_source0.is_InvalidMissingDeltaDeclaration) {
          return _dafny.Seq.UnicodeFromString("invalid_missing_delta_declaration");
        }
      }
      {
        if (_source0.is_InvalidDuplicateField) {
          return _dafny.Seq.UnicodeFromString("invalid_duplicate_field");
        }
      }
      {
        if (_source0.is_InvalidConflictingDeclaration) {
          return _dafny.Seq.UnicodeFromString("invalid_conflicting_declaration");
        }
      }
      {
        if (_source0.is_InvalidUnknownField) {
          return _dafny.Seq.UnicodeFromString("invalid_unknown_field");
        }
      }
      {
        if (_source0.is_InvalidInvalidDisposition) {
          return _dafny.Seq.UnicodeFromString("invalid_invalid_disposition");
        }
      }
      {
        if (_source0.is_InvalidInputTooLarge) {
          return _dafny.Seq.UnicodeFromString("invalid_input_too_large");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("invalid_malformed_obligation_row");
      }
    };
    static LTag(l) {
      let _source0 = l;
      {
        if (_source0.is_FreshLocal) {
          return _dafny.Seq.UnicodeFromString("fresh_local");
        }
      }
      {
        if (_source0.is_Restore) {
          return _dafny.Seq.UnicodeFromString("restore");
        }
      }
      {
        if (_source0.is_QueuedFollowUp) {
          return _dafny.Seq.UnicodeFromString("queued_followup");
        }
      }
      {
        if (_source0.is_AutomaticContinuation) {
          return _dafny.Seq.UnicodeFromString("automatic_continuation");
        }
      }
      {
        return _dafny.Seq.UnicodeFromString("other");
      }
    };
    static EffTag(e) {
      return _dafny.Seq.Concat(_dafny.Seq.Concat(Pag01Harness.__default.BTag((e).dtor_providerTurn), Pag01Harness.__default.BTag((e).dtor_twlInitialization)), Pag01Harness.__default.BTag((e).dtor_commandExecution));
    };
    static RowOf(key, d) {
      return _dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("ROW "), key), _dafny.Seq.UnicodeFromString("|")), Pag01Harness.__default.VTag((d).dtor_verdict)), _dafny.Seq.UnicodeFromString("|")), Pag01Harness.__default.RTag((d).dtor_reason)), _dafny.Seq.UnicodeFromString("|")), Pag01Harness.__default.EffTag((d).dtor_effects)), _dafny.Seq.UnicodeFromString("\n"));
    };
    static StructuredKey(f, o) {
      return _dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("kind=structured;fa="), Pag01Harness.__default.BTag((f).dtor_gitRefAlignment)), Pag01Harness.__default.BTag((f).dtor_readOnlyRecon)), Pag01Harness.__default.BTag((f).dtor_sourceChange)), Pag01Harness.__default.BTag((f).dtor_formalQualification)), Pag01Harness.__default.BTag((f).dtor_unclassified)), _dafny.Seq.UnicodeFromString(";ob=")), Pag01Harness.__default.BTag((o).dtor_gitIdentity)), Pag01Harness.__default.BTag((o).dtor_targetedExecCheck)), Pag01Harness.__default.BTag((o).dtor_broadBuildCohort)), Pag01Harness.__default.BTag((o).dtor_formalQualification)), Pag01Harness.__default.BTag((o).dtor_mandatoryLedgerDecomposition)), Pag01Harness.__default.BTag((o).dtor_unknown));
    };
    static Main(__noArgsParameter) {
      let _0_falses;
      _0_falses = _dafny.Seq.of(false, true);
      let _1_falses2;
      _1_falses2 = _dafny.Seq.of(false, true);
      let _2_falses3;
      _2_falses3 = _dafny.Seq.of(false, true);
      let _3_falses4;
      _3_falses4 = _dafny.Seq.of(false, true);
      let _4_falses5;
      _4_falses5 = _dafny.Seq.of(false, true);
      let _5_o1;
      _5_o1 = _dafny.Seq.of(false, true);
      let _6_o2;
      _6_o2 = _dafny.Seq.of(false, true);
      let _7_o3;
      _7_o3 = _dafny.Seq.of(false, true);
      let _8_o4;
      _8_o4 = _dafny.Seq.of(false, true);
      let _9_o5;
      _9_o5 = _dafny.Seq.of(false, true);
      let _10_o6;
      _10_o6 = _dafny.Seq.of(false, true);
      process.stdout.write((_dafny.Seq.UnicodeFromString("PAG01_ROWS_BEGIN\n")).toVerbatimString(false));
      let _11_count;
      _11_count = _dafny.ZERO;
      let _hi0 = new BigNumber(2);
      for (let _12_i = _dafny.ZERO; _12_i.isLessThan(_hi0); _12_i = _12_i.plus(_dafny.ONE)) {
        let _hi1 = new BigNumber(2);
        for (let _13_j = _dafny.ZERO; _13_j.isLessThan(_hi1); _13_j = _13_j.plus(_dafny.ONE)) {
          let _hi2 = new BigNumber(2);
          for (let _14_k = _dafny.ZERO; _14_k.isLessThan(_hi2); _14_k = _14_k.plus(_dafny.ONE)) {
            let _hi3 = new BigNumber(2);
            for (let _15_l = _dafny.ZERO; _15_l.isLessThan(_hi3); _15_l = _15_l.plus(_dafny.ONE)) {
              let _hi4 = new BigNumber(2);
              for (let _16_m = _dafny.ZERO; _16_m.isLessThan(_hi4); _16_m = _16_m.plus(_dafny.ONE)) {
                let _hi5 = new BigNumber(2);
                for (let _17_a = _dafny.ZERO; _17_a.isLessThan(_hi5); _17_a = _17_a.plus(_dafny.ONE)) {
                  let _hi6 = new BigNumber(2);
                  for (let _18_b = _dafny.ZERO; _18_b.isLessThan(_hi6); _18_b = _18_b.plus(_dafny.ONE)) {
                    let _hi7 = new BigNumber(2);
                    for (let _19_c = _dafny.ZERO; _19_c.isLessThan(_hi7); _19_c = _19_c.plus(_dafny.ONE)) {
                      let _hi8 = new BigNumber(2);
                      for (let _20_d = _dafny.ZERO; _20_d.isLessThan(_hi8); _20_d = _20_d.plus(_dafny.ONE)) {
                        let _hi9 = new BigNumber(2);
                        for (let _21_e = _dafny.ZERO; _21_e.isLessThan(_hi9); _21_e = _21_e.plus(_dafny.ONE)) {
                          let _hi10 = new BigNumber(2);
                          for (let _22_g = _dafny.ZERO; _22_g.isLessThan(_hi10); _22_g = _22_g.plus(_dafny.ONE)) {
                            let _23_f;
                            _23_f = Pag01PromptWorkScopeAdmission.Facts.create_Facts((_0_falses)[_12_i], (_1_falses2)[_13_j], (_2_falses3)[_14_k], (_3_falses4)[_15_l], (_4_falses5)[_16_m]);
                            let _24_o;
                            _24_o = Pag01PromptWorkScopeAdmission.Obligations.create_Obligations((_5_o1)[_17_a], (_6_o2)[_18_b], (_7_o3)[_19_c], (_8_o4)[_20_d], (_9_o5)[_21_e], (_10_o6)[_22_g]);
                            let _25_structured;
                            _25_structured = Pag01PromptWorkScopeAdmission.Structured.create_WellFormed(_23_f, _24_o);
                            let _26_dec;
                            _26_dec = Pag01PromptWorkScopeAdmission.__default.Decide(Pag01PromptWorkScopeAdmission.Lifecycle.create_FreshLocal(), _25_structured, true);
                            process.stdout.write((Pag01Harness.__default.RowOf(Pag01Harness.__default.StructuredKey(_23_f, _24_o), _26_dec)).toVerbatimString(false));
                            _11_count = (_11_count).plus(_dafny.ONE);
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
      let _27_malformedReasons;
      _27_malformedReasons = _dafny.Seq.of(Pag01PromptWorkScopeAdmission.Reason.create_InvalidMissingPurpose(), Pag01PromptWorkScopeAdmission.Reason.create_InvalidMissingDeltaDeclaration(), Pag01PromptWorkScopeAdmission.Reason.create_InvalidDuplicateField(), Pag01PromptWorkScopeAdmission.Reason.create_InvalidConflictingDeclaration(), Pag01PromptWorkScopeAdmission.Reason.create_InvalidUnknownField(), Pag01PromptWorkScopeAdmission.Reason.create_InvalidInvalidDisposition(), Pag01PromptWorkScopeAdmission.Reason.create_InvalidInputTooLarge(), Pag01PromptWorkScopeAdmission.Reason.create_InvalidMalformedObligationRow());
      let _hi11 = new BigNumber((_27_malformedReasons).length);
      for (let _28_i = _dafny.ZERO; _28_i.isLessThan(_hi11); _28_i = _28_i.plus(_dafny.ONE)) {
        let _29_r;
        _29_r = (_27_malformedReasons)[_28_i];
        let _30_dec;
        _30_dec = Pag01PromptWorkScopeAdmission.__default.Decide(Pag01PromptWorkScopeAdmission.Lifecycle.create_FreshLocal(), Pag01PromptWorkScopeAdmission.Structured.create_Malformed(_29_r), true);
        process.stdout.write((Pag01Harness.__default.RowOf(_dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("kind=malformed;r="), Pag01Harness.__default.RTag(_29_r)), _30_dec)).toVerbatimString(false));
        _11_count = (_11_count).plus(_dafny.ONE);
      }
      let _31_lifecycles;
      _31_lifecycles = _dafny.Seq.of(Pag01PromptWorkScopeAdmission.Lifecycle.create_Restore(), Pag01PromptWorkScopeAdmission.Lifecycle.create_QueuedFollowUp(), Pag01PromptWorkScopeAdmission.Lifecycle.create_AutomaticContinuation(), Pag01PromptWorkScopeAdmission.Lifecycle.create_OtherLifecycle());
      let _32_f0;
      _32_f0 = Pag01PromptWorkScopeAdmission.Facts.create_Facts(false, false, false, false, false);
      let _33_o0;
      _33_o0 = Pag01PromptWorkScopeAdmission.Obligations.create_Obligations(false, false, false, false, false, false);
      let _hi12 = new BigNumber((_31_lifecycles).length);
      for (let _34_i = _dafny.ZERO; _34_i.isLessThan(_hi12); _34_i = _34_i.plus(_dafny.ONE)) {
        let _35_lc;
        _35_lc = (_31_lifecycles)[_34_i];
        let _36_dec;
        _36_dec = Pag01PromptWorkScopeAdmission.__default.Decide(_35_lc, Pag01PromptWorkScopeAdmission.Structured.create_WellFormed(_32_f0, _33_o0), true);
        process.stdout.write((Pag01Harness.__default.RowOf(_dafny.Seq.Concat(_dafny.Seq.UnicodeFromString("kind=lifecycle;l="), Pag01Harness.__default.LTag(_35_lc)), _36_dec)).toVerbatimString(false));
        _11_count = (_11_count).plus(_dafny.ONE);
      }
      let _37_un;
      _37_un = Pag01PromptWorkScopeAdmission.__default.Decide(Pag01PromptWorkScopeAdmission.Lifecycle.create_FreshLocal(), Pag01PromptWorkScopeAdmission.Structured.create_WellFormed(_32_f0, _33_o0), false);
      process.stdout.write((Pag01Harness.__default.RowOf(_dafny.Seq.UnicodeFromString("kind=unstructured"), _37_un)).toVerbatimString(false));
      _11_count = (_11_count).plus(_dafny.ONE);
      process.stdout.write((_dafny.Seq.UnicodeFromString("PAG01_ROWS_COUNT ")).toVerbatimString(false));
      process.stdout.write(_dafny.toString(_11_count));
      process.stdout.write((_dafny.Seq.UnicodeFromString("\n")).toVerbatimString(false));
      process.stdout.write((_dafny.Seq.UnicodeFromString("PAG01_ROWS_END\n")).toVerbatimString(false));
      return;
    }
  };
  return $module;
})(); // end of module Pag01Harness
let _module = (function() {
  let $module = {};

  return $module;
})(); // end of module _module
_dafny.HandleHaltExceptions(() => Pag01Harness.__default.Main(_dafny.UnicodeFromMainArguments(require('process').argv)));
