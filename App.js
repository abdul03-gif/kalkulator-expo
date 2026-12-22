import React, { useMemo, useState } from 'react';
import {
  Image,
  Modal,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar as RNStatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useColorScheme,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';

const OPERATORS = ['+', '−', '×', '÷', '^'];

function formatNumber(num) {
  if (typeof num !== 'number' || !Number.isFinite(num)) {
    throw new Error('Tidak bisa dibagi nol');
  }
  if (Object.is(num, -0)) num = 0;
  const abs = Math.abs(num);
  if (abs !== 0 && (abs >= 1e12 || abs < 1e-8)) {
    return num.toExponential(8).replace(/\.?0+e/, 'e');
  }
  return String(parseFloat(num.toPrecision(12)));
}

function factorial(n) {
  if (!Number.isFinite(n) || n < 0 || !Number.isInteger(n)) {
    throw new Error('Faktorial hanya untuk bilangan bulat ≥ 0');
  }
  if (n > 170) throw new Error('Hasil terlalu besar');
  let res = 1;
  for (let i = 2; i <= n; i++) res *= i;
  return res;
}

function tokenize(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (ch === ' ' || ch === '\t') {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      if ((numStr.match(/\./g) || []).length > 1 || numStr === '.') {
        throw new Error('Ekspresi tidak valid');
      }
      tokens.push({ type: 'num', value: parseFloat(numStr) });
      continue;
    }
    if (/[a-zA-Z]/.test(ch)) {
      let name = '';
      while (i < expr.length && /[a-zA-Z]/.test(expr[i])) {
        name += expr[i++];
      }
      if (name === 'e') {
        tokens.push({ type: 'num', value: Math.E });
      } else if (['sin', 'cos', 'tan', 'log', 'ln', 'sqrt'].includes(name)) {
        tokens.push({ type: 'func', value: name });
      } else {
        throw new Error('Ekspresi tidak valid');
      }
      continue;
    }
    if (ch === 'π') {
      tokens.push({ type: 'num', value: Math.PI });
      i++;
      continue;
    }
    if (ch === '×' || ch === '*') {
      tokens.push({ type: 'op', value: '*' });
      i++;
      continue;
    }
    if (ch === '÷' || ch === '/') {
      tokens.push({ type: 'op', value: '/' });
      i++;
      continue;
    }
    if (ch === '−' || ch === '-') {
      tokens.push({ type: 'op', value: '-' });
      i++;
      continue;
    }
    if (ch === '+' || ch === '^' || ch === '%' || ch === '!') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    throw new Error('Ekspresi tidak valid');
  }

  const out = [];
  for (let j = 0; j < tokens.length; j++) {
    const cur = tokens[j];
    if (out.length > 0) {
      const prev = out[out.length - 1];
      const prevEndsVal =
        prev.type === 'num' ||
        (prev.type === 'paren' && prev.value === ')') ||
        (prev.type === 'op' && (prev.value === '!' || prev.value === '%'));
      const curStartsVal =
        cur.type === 'num' ||
        cur.type === 'func' ||
        (cur.type === 'paren' && cur.value === '(');
      if (prevEndsVal && curStartsVal) {
        out.push({ type: 'op', value: '*' });
      }
    }
    out.push(cur);
  }
  return out;
}

function evaluateExpression(rawExpr, angleMode) {
  if (!rawExpr || !rawExpr.trim()) return 0;

  let expr = rawExpr;
  let openCount = 0;
  for (const ch of expr) {
    if (ch === '(') openCount++;
    else if (ch === ')') openCount--;
  }
  while (openCount > 0) {
    expr += ')';
    openCount--;
  }

  const tokens = tokenize(expr);
  if (tokens.length === 0) return 0;
  let pos = 0;

  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parseExpr() {
    let left = parseTerm();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseTerm();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  function parseTerm() {
    let left = parsePower();
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parsePower();
      if (op === '/') {
        if (right === 0) throw new Error('Tidak bisa dibagi nol');
        left = left / right;
      } else {
        left = left * right;
      }
    }
    return left;
  }

  function parsePower() {
    let base = parseUnary();
    if (peek() && peek().type === 'op' && peek().value === '^') {
      consume();
      const exp = parsePower();
      base = Math.pow(base, exp);
    }
    return base;
  }

  function parseUnary() {
    if (peek() && peek().type === 'op' && peek().value === '+') {
      consume();
      return parseUnary();
    }
    if (peek() && peek().type === 'op' && peek().value === '-') {
      consume();
      return -parseUnary();
    }
    return parsePostfix();
  }

  function parsePostfix() {
    let val = parsePrimary();
    while (peek() && peek().type === 'op' && (peek().value === '!' || peek().value === '%')) {
      const op = consume().value;
      if (op === '!') val = factorial(val);
      else if (op === '%') val = val / 100;
    }
    return val;
  }

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Ekspresi tidak lengkap');
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    if (tok.type === 'func') {
      consume();
      if (!peek() || peek().type !== 'paren' || peek().value !== '(') {
        throw new Error('Ekspresi tidak valid');
      }
      consume();
      const arg = parseExpr();
      if (!peek() || peek().type !== 'paren' || peek().value !== ')') {
        throw new Error('Ekspresi tidak valid');
      }
      consume();
      const rad = angleMode === 'DEG' ? (arg * Math.PI) / 180 : arg;
      switch (tok.value) {
        case 'sin': {
          const s = Math.sin(rad);
          return Math.abs(s) < 1e-12 ? 0 : s;
        }
        case 'cos': {
          const c = Math.cos(rad);
          return Math.abs(c) < 1e-12 ? 0 : c;
        }
        case 'tan': {
          if (angleMode === 'DEG' && Math.abs(arg % 180) === 90) {
            throw new Error('Tak terdefinisi');
          }
          const t = Math.tan(rad);
          return Math.abs(t) < 1e-12 ? 0 : t;
        }
        case 'log':
          if (arg <= 0) throw new Error('Input harus > 0');
          return Math.log10(arg);
        case 'ln':
          if (arg <= 0) throw new Error('Input harus > 0');
          return Math.log(arg);
        case 'sqrt':
          if (arg < 0) throw new Error('Akar bilangan negatif');
          return Math.sqrt(arg);
        default:
          throw new Error('Fungsi tidak dikenal');
      }
    }
    if (tok.type === 'paren' && tok.value === '(') {
      consume();
      const val = parseExpr();
      if (!peek() || peek().type !== 'paren' || peek().value !== ')') {
        throw new Error('Ekspresi tidak valid');
      }
      consume();
      return val;
    }
    throw new Error('Ekspresi tidak valid');
  }

  const result = parseExpr();
  if (pos !== tokens.length) throw new Error('Ekspresi tidak valid');
  if (!Number.isFinite(result)) throw new Error('Tidak bisa dibagi nol');
  return result;
}

export default function App() {
  const systemScheme = useColorScheme();
  const [darkOverride, setDarkOverride] = useState(null);
  const isDark = darkOverride === null ? systemScheme === 'dark' : darkOverride;

  const [expression, setExpression] = useState('');
  const [lastResult, setLastResult] = useState(null);
  const [justEvaluated, setJustEvaluated] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [mode, setMode] = useState('standard'); // 'standard' | 'scientific'
  const [angleMode, setAngleMode] = useState('DEG'); // 'DEG' | 'RAD'
  const [memory, setMemory] = useState(0);
  const [history, setHistory] = useState([]);
  const [historyOpen, setHistoryOpen] = useState(false);

  const theme = useMemo(
    () =>
      isDark
        ? {
            bg: '#0f172a',
            card: '#1e293b',
            surface: '#0b1220',
            border: '#334155',
            text: '#f8fafc',
            muted: '#94a3b8',
            primary: '#3b82f6',
            primaryText: '#ffffff',
            secondary: '#334155',
            secondaryText: '#e2e8f0',
            opText: '#60a5fa',
            error: '#f87171',
          }
        : {
            bg: '#f1f5f9',
            card: '#ffffff',
            surface: '#f8fafc',
            border: '#e2e8f0',
            text: '#0f172a',
            muted: '#64748b',
            primary: '#2563eb',
            primaryText: '#ffffff',
            secondary: '#e2e8f0',
            secondaryText: '#0f172a',
            opText: '#2563eb',
            error: '#dc2626',
          },
    [isDark]
  );

  const previewText = useMemo(() => {
    if (errorMsg || justEvaluated || !expression) return '';
    if (!/[+\−×÷^%!πe(]/.test(expression)) return '';
    try {
      return `= ${formatNumber(evaluateExpression(expression, angleMode))}`;
    } catch {
      return '';
    }
  }, [expression, justEvaluated, errorMsg, angleMode]);

  const displayMain = useMemo(() => {
    if (errorMsg) return errorMsg;
    if (justEvaluated && lastResult !== null) {
      try {
        return formatNumber(lastResult);
      } catch {
        return 'Error';
      }
    }
    return expression || '0';
  }, [errorMsg, justEvaluated, lastResult, expression]);

  const displayExpr = justEvaluated && !errorMsg ? `${expression} =` : '';

  const getCurrentNumber = () => {
    if (errorMsg) return null;
    if (justEvaluated && lastResult !== null) return lastResult;
    try {
      return evaluateExpression(expression || '0', angleMode);
    } catch {
      return null;
    }
  };

  const resetError = () => {
    if (errorMsg) setErrorMsg('');
  };

  const appendDigit = (digit) => {
    if (errorMsg || justEvaluated) {
      setErrorMsg('');
      setJustEvaluated(false);
      setLastResult(null);
      setExpression(digit);
      return;
    }
    const lastToken = expression.split(/[+\−×÷^(]/).pop();
    if (digit === '0' && lastToken === '0') return;
    if (lastToken === '0' && digit !== '0') {
      setExpression(expression.slice(0, -1) + digit);
    } else {
      setExpression(expression + digit);
    }
  };

  const appendDot = () => {
    if (errorMsg || justEvaluated) {
      setErrorMsg('');
      setJustEvaluated(false);
      setLastResult(null);
      setExpression('0.');
      return;
    }
    const lastToken = expression.split(/[+\−×÷^(]/).pop();
    if (lastToken.includes('.')) return;
    setExpression(expression + (!lastToken ? '0.' : '.'));
  };

  const appendOperator = (op) => {
    if (errorMsg) return;
    let base = expression;
    if (justEvaluated && lastResult !== null) {
      base = formatNumber(lastResult);
      setJustEvaluated(false);
    }
    if (!base) {
      if (op === '−') setExpression('−');
      return;
    }
    const lastChar = base[base.length - 1];
    if (OPERATORS.includes(lastChar)) {
      setExpression(base.slice(0, -1) + op);
    } else if (lastChar === '(' && op !== '−') {
      return;
    } else {
      setExpression(base + op);
    }
  };

  const appendInsert = (txt) => {
    if (errorMsg || justEvaluated) {
      setErrorMsg('');
      setJustEvaluated(false);
      setLastResult(null);
      setExpression(txt);
      return;
    }
    setExpression(expression + txt);
  };

  const clearAll = () => {
    setExpression('');
    setLastResult(null);
    setJustEvaluated(false);
    setErrorMsg('');
  };

  const backspace = () => {
    if (errorMsg) {
      clearAll();
      return;
    }
    let base = expression;
    if (justEvaluated) {
      base = lastResult !== null ? formatNumber(lastResult) : '';
      setJustEvaluated(false);
    }
    const funcMatch = base.match(/(sin|cos|tan|log|ln|sqrt)\($/);
    if (funcMatch) {
      setExpression(base.slice(0, -funcMatch[0].length));
    } else {
      setExpression(base.slice(0, -1));
    }
  };

  const applyPercent = () => {
    if (errorMsg) return;
    if (justEvaluated && lastResult !== null) {
      setExpression(`${formatNumber(lastResult)}%`);
      setJustEvaluated(false);
      return;
    }
    if (expression && /[0-9)πe]/.test(expression[expression.length - 1])) {
      setExpression(expression + '%');
    }
  };

  const applyNegate = () => {
    if (errorMsg) return;
    if (justEvaluated && lastResult !== null) {
      const next = -lastResult;
      setLastResult(next);
      setExpression(formatNumber(next));
      setJustEvaluated(false);
      return;
    }
    if (!expression) {
      setExpression('−');
      return;
    }
    if (/^[−-]?[0-9.]+$/.test(expression)) {
      if (expression.startsWith('−') || expression.startsWith('-')) {
        setExpression(expression.slice(1));
      } else {
        setExpression('−' + expression);
      }
    } else {
      setExpression(`−(${expression})`);
    }
  };

  const calculateWithExpr = (targetExpr) => {
    const cleanExpr = targetExpr.replace(/[+\−×÷^]+$/, '');
    if (!cleanExpr) return;
    try {
      const val = evaluateExpression(cleanExpr, angleMode);
      const formatted = formatNumber(val);
      setExpression(cleanExpr);
      setLastResult(val);
      setJustEvaluated(true);
      setErrorMsg('');
      setHistory((prev) => {
        if (prev.length > 0 && prev[0].expression === cleanExpr && prev[0].result === formatted) {
          return prev;
        }
        return [{ expression: cleanExpr, result: formatted }, ...prev].slice(0, 30);
      });
    } catch (err) {
      setErrorMsg(err.message || 'Ekspresi tidak valid');
      setJustEvaluated(false);
    }
  };

  const calculate = () => {
    if (errorMsg || !expression) return;
    calculateWithExpr(expression);
  };

  const applySquare = () => {
    if (errorMsg) return;
    if (justEvaluated && lastResult !== null) {
      const next = `(${formatNumber(lastResult)})^2`;
      setJustEvaluated(false);
      calculateWithExpr(next);
      return;
    }
    if (!expression) return;
    setExpression(expression + '^2');
  };

  const applyFactorial = () => {
    if (errorMsg) return;
    if (justEvaluated && lastResult !== null) {
      const next = `${formatNumber(lastResult)}!`;
      setJustEvaluated(false);
      calculateWithExpr(next);
      return;
    }
    if (!expression) return;
    setExpression(expression + '!');
  };

  const applyReciprocal = () => {
    if (errorMsg) return;
    const val = getCurrentNumber();
    if (val === null) return;
    if (val === 0) {
      setErrorMsg('Tidak bisa dibagi nol');
      setJustEvaluated(false);
      return;
    }
    setJustEvaluated(false);
    calculateWithExpr(`1÷(${formatNumber(val)})`);
  };

  const handleMemory = (act) => {
    resetError();
    if (act === 'mc') {
      setMemory(0);
    } else if (act === 'mr') {
      if (memory === 0) return;
      const valStr = formatNumber(memory);
      if (errorMsg || justEvaluated) {
        setExpression(valStr);
        setJustEvaluated(false);
      } else {
        setExpression(expression + valStr);
      }
    } else {
      const cur = getCurrentNumber();
      if (cur === null) return;
      if (act === 'ms') setMemory(cur);
      if (act === 'm+') setMemory((m) => m + cur);
      if (act === 'm-') setMemory((m) => m - cur);
    }
  };

  const renderBtn = (label, onPress, opts = {}) => {
    const {
      bg = theme.surface,
      color = theme.text,
      border = true,
      small = false,
      disabled = false,
      bold = false,
      fontSize,
    } = opts;
    return (
      <TouchableOpacity
        key={label}
        activeOpacity={0.7}
        disabled={disabled}
        onPress={onPress}
        style={[
          styles.btn,
          small ? styles.btnSmall : styles.btnNormal,
          {
            backgroundColor: bg,
            borderColor: border ? theme.border : 'transparent',
            borderWidth: border ? 1 : 0,
            opacity: disabled ? 0.4 : 1,
          },
        ]}
      >
        <Text
          style={{
            color,
            fontSize: fontSize || (small ? 14 : 22),
            fontWeight: bold ? '700' : '500',
          }}
        >
          {label}
        </Text>
      </TouchableOpacity>
    );
  };

  const topPad = Platform.OS === 'android' ? RNStatusBar.currentHeight || 0 : 0;

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: theme.bg, paddingTop: topPad }]}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <View style={styles.brandRow}>
            <Image
              source={require('./assets/icon.png')}
              style={styles.logo}
              resizeMode="cover"
            />
            <Text style={[styles.title, { color: theme.text }]}>Kalkulator</Text>
          </View>

          <View style={styles.headerActions}>
            <View style={[styles.segmented, { backgroundColor: theme.card, borderColor: theme.border }]}>
              <Pressable
                onPress={() => setMode('standard')}
                style={[
                  styles.segBtn,
                  mode === 'standard' && { backgroundColor: theme.primary },
                ]}
              >
                <Text
                  style={[
                    styles.segText,
                    { color: mode === 'standard' ? theme.primaryText : theme.muted },
                  ]}
                >
                  Standar
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setMode('scientific')}
                style={[
                  styles.segBtn,
                  mode === 'scientific' && { backgroundColor: theme.primary },
                ]}
              >
                <Text
                  style={[
                    styles.segText,
                    { color: mode === 'scientific' ? theme.primaryText : theme.muted },
                  ]}
                >
                  Ilmiah
                </Text>
              </Pressable>
            </View>

            <TouchableOpacity
              onPress={() => setHistoryOpen(true)}
              style={[styles.iconBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Text style={{ color: theme.text, fontSize: 12, fontWeight: '600' }}>
                Riwayat{history.length > 0 ? ` (${history.length})` : ''}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => setDarkOverride(!isDark)}
              style={[styles.iconBtn, { backgroundColor: theme.card, borderColor: theme.border }]}
            >
              <Text style={{ fontSize: 14 }}>{isDark ? '☀️' : '🌙'}</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Display */}
        <View style={[styles.display, { backgroundColor: theme.card, borderColor: theme.border }]}>
          <View style={styles.badgesRow}>
            {memory !== 0 && (
              <View style={[styles.badge, { backgroundColor: theme.primary }]}>
                <Text style={{ color: theme.primaryText, fontSize: 11, fontWeight: '700' }}>M</Text>
              </View>
            )}
            {mode === 'scientific' && (
              <TouchableOpacity
                onPress={() => setAngleMode(angleMode === 'DEG' ? 'RAD' : 'DEG')}
                style={[styles.badge, { backgroundColor: theme.secondary }]}
              >
                <Text style={{ color: theme.secondaryText, fontSize: 11, fontWeight: '700' }}>
                  {angleMode}
                </Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.displayContent}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.displayScroll}
              contentContainerStyle={styles.scrollEnd}
            >
              <Text style={[styles.exprText, { color: theme.muted }]} numberOfLines={1}>
                {displayExpr}
              </Text>
            </ScrollView>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={styles.displayScroll}
              contentContainerStyle={styles.scrollEnd}
            >
              <Text
                style={[
                  styles.resultText,
                  { color: errorMsg ? theme.error : theme.text },
                ]}
                numberOfLines={1}
                adjustsFontSizeToFit
              >
                {displayMain}
              </Text>
            </ScrollView>

            <Text style={[styles.previewText, { color: theme.muted }]} numberOfLines={1}>
              {previewText}
            </Text>
          </View>
        </View>

        {/* Memory Row */}
        <View style={styles.row5}>
          {renderBtn('MC', () => handleMemory('mc'), { small: true, disabled: memory === 0 })}
          {renderBtn('MR', () => handleMemory('mr'), { small: true, disabled: memory === 0 })}
          {renderBtn('M+', () => handleMemory('m+'), { small: true })}
          {renderBtn('M−', () => handleMemory('m-'), { small: true })}
          {renderBtn('MS', () => handleMemory('ms'), { small: true })}
        </View>

        {/* Scientific Keypad */}
        {mode === 'scientific' && (
          <View style={styles.sciWrap}>
            <View style={styles.row5}>
              {renderBtn(angleMode, () => setAngleMode(angleMode === 'DEG' ? 'RAD' : 'DEG'), {
                small: true,
                bg: theme.secondary,
                color: theme.secondaryText,
                border: false,
                bold: true,
              })}
              {renderBtn('sin', () => appendInsert('sin('), { small: true })}
              {renderBtn('cos', () => appendInsert('cos('), { small: true })}
              {renderBtn('tan', () => appendInsert('tan('), { small: true })}
              {renderBtn('n!', applyFactorial, { small: true })}
            </View>
            <View style={styles.row5}>
              {renderBtn('log', () => appendInsert('log('), { small: true })}
              {renderBtn('ln', () => appendInsert('ln('), { small: true })}
              {renderBtn('√', () => appendInsert('sqrt('), { small: true })}
              {renderBtn('x²', applySquare, { small: true })}
              {renderBtn('xʸ', () => appendOperator('^'), { small: true })}
            </View>
            <View style={styles.row5}>
              {renderBtn('(', () => appendInsert('('), { small: true })}
              {renderBtn(')', () => appendInsert(')'), { small: true })}
              {renderBtn('π', () => appendInsert('π'), { small: true })}
              {renderBtn('e', () => appendInsert('e'), { small: true })}
              {renderBtn('1/x', applyReciprocal, { small: true })}
            </View>
          </View>
        )}

        {/* Standard Keypad */}
        <View style={styles.keypad}>
          <View style={[styles.row4, { height: mode === 'scientific' ? 54 : 64 }]}>
            {renderBtn('C', clearAll, { bg: theme.secondary, color: theme.error, border: false, bold: true })}
            {renderBtn('⌫', backspace, { bg: theme.secondary, color: theme.secondaryText, border: false })}
            {renderBtn('%', applyPercent, { bg: theme.secondary, color: theme.secondaryText, border: false })}
            {renderBtn('÷', () => appendOperator('÷'), { bg: theme.secondary, color: theme.opText, border: false, bold: true, fontSize: 26 })}
          </View>
          <View style={[styles.row4, { height: mode === 'scientific' ? 54 : 64 }]}>
            {renderBtn('7', () => appendDigit('7'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('8', () => appendDigit('8'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('9', () => appendDigit('9'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('×', () => appendOperator('×'), { bg: theme.secondary, color: theme.opText, border: false, bold: true, fontSize: 26 })}
          </View>
          <View style={[styles.row4, { height: mode === 'scientific' ? 54 : 64 }]}>
            {renderBtn('4', () => appendDigit('4'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('5', () => appendDigit('5'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('6', () => appendDigit('6'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('−', () => appendOperator('−'), { bg: theme.secondary, color: theme.opText, border: false, bold: true, fontSize: 26 })}
          </View>
          <View style={[styles.row4, { height: mode === 'scientific' ? 54 : 64 }]}>
            {renderBtn('1', () => appendDigit('1'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('2', () => appendDigit('2'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('3', () => appendDigit('3'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('+', () => appendOperator('+'), { bg: theme.secondary, color: theme.opText, border: false, bold: true, fontSize: 26 })}
          </View>
          <View style={[styles.row4, { height: mode === 'scientific' ? 54 : 64 }]}>
            {renderBtn('±', applyNegate, { bg: theme.card, fontSize: 22 })}
            {renderBtn('0', () => appendDigit('0'), { bg: theme.card, bold: true, fontSize: 24 })}
            {renderBtn('.', appendDot, { bg: theme.card, bold: true, fontSize: 26 })}
            {renderBtn('=', calculate, { bg: theme.primary, color: theme.primaryText, border: false, bold: true, fontSize: 26 })}
          </View>
        </View>
      </View>

      {/* History Modal */}
      <Modal visible={historyOpen} animationType="slide" transparent onRequestClose={() => setHistoryOpen(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { backgroundColor: theme.card, borderColor: theme.border }]}>
            <View style={[styles.modalHeader, { borderBottomColor: theme.border }]}>
              <Text style={[styles.modalTitle, { color: theme.text }]}>Riwayat Perhitungan</Text>
              <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                {history.length > 0 && (
                  <TouchableOpacity onPress={() => setHistory([])}>
                    <Text style={{ color: theme.error, fontSize: 13, fontWeight: '600' }}>Hapus semua</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity onPress={() => setHistoryOpen(false)}>
                  <Text style={{ color: theme.primary, fontSize: 14, fontWeight: '700' }}>Tutup</Text>
                </TouchableOpacity>
              </View>
            </View>

            <ScrollView style={{ marginTop: 12 }} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
              {history.length === 0 ? (
                <Text style={{ color: theme.muted, textAlign: 'center', paddingVertical: 32, fontSize: 14 }}>
                  Belum ada riwayat perhitungan.
                </Text>
              ) : (
                history.map((item, idx) => (
                  <TouchableOpacity
                    key={`${item.expression}-${idx}`}
                    onPress={() => {
                      setExpression(item.result);
                      setLastResult(parseFloat(item.result));
                      setJustEvaluated(false);
                      setErrorMsg('');
                      setHistoryOpen(false);
                    }}
                    style={[styles.historyItem, { backgroundColor: theme.surface, borderColor: theme.border }]}
                  >
                    <Text style={{ color: theme.muted, fontSize: 13 }}>{item.expression} =</Text>
                    <Text style={{ color: theme.text, fontSize: 20, fontWeight: '700' }}>{item.result}</Text>
                  </TouchableOpacity>
                ))
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    flex: 1,
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 20,
    gap: 10,
  },
  header: {
    gap: 10,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  logo: {
    width: 34,
    height: 34,
    borderRadius: 9,
  },
  title: {
    fontSize: 22,
    fontWeight: '700',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
  },
  segBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 9,
  },
  segText: {
    fontSize: 12,
    fontWeight: '600',
  },
  iconBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  display: {
    flex: 1,
    minHeight: 104,
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 16,
    paddingVertical: 12,
    justifyContent: 'space-between',
  },
  badgesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 22,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  displayContent: {
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
  },
  displayScroll: {
    flexGrow: 0,
    alignSelf: 'stretch',
  },
  scrollEnd: {
    flexGrow: 1,
    justifyContent: 'flex-end',
    alignItems: 'flex-end',
  },
  exprText: {
    fontSize: 16,
    lineHeight: 22,
  },
  resultText: {
    fontSize: 44,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    lineHeight: 52,
  },
  previewText: {
    textAlign: 'right',
    fontSize: 14,
    minHeight: 18,
    marginTop: 2,
  },
  row5: {
    flexDirection: 'row',
    gap: 8,
  },
  row4: {
    flexDirection: 'row',
    gap: 10,
  },
  sciWrap: {
    gap: 8,
  },
  keypad: {
    gap: 10,
  },
  btn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
  },
  btnNormal: {
    height: '100%',
  },
  btnSmall: {
    height: 40,
    borderRadius: 11,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    padding: 18,
    maxHeight: '70%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 12,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  historyItem: {
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'flex-end',
    gap: 2,
  },
});
