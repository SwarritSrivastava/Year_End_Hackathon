export const solutions = {
  withdraw: `def withdraw(balance, amount):
    if amount < 0 or amount > balance:
        raise ValueError("invalid amount")
    return balance - amount`,
  distinction: `def distinction(score):
    if type(score) is not int or not 0 <= score <= 100:
        raise ValueError("invalid score")
    if score >= 75:
        return "distinction"
    return "pass" if score >= 40 else "fail"`,
  "stack-peek": `class Stack:
    def __init__(self):
        self._items = []
    def push(self, item):
        self._items.append(item)
    def pop(self):
        return self._items.pop()
    def peek(self):
        return self._items[-1]`,
  factorial: `def factorial(n):
    if type(n) is not int or n < 0:
        raise ValueError("invalid count")
    result = 1
    for value in range(2, n + 1):
        result *= value
    return result`,
  "count-words": `import re
def count_words(text):
    if not isinstance(text, str):
        raise ValueError("expected text")
    counts = {}
    for word in re.findall(r"[a-zA-Z]+", text):
        word = word.lower()
        counts[word] = counts.get(word, 0) + 1
    return counts`,
  "queue-dequeue": `class Queue:
    def __init__(self):
        self.items = []
    def enqueue(self, item):
        self.items.append(item)
    def dequeue(self):
        return self.items.pop(0)`,
  "summarise-sales": `def total_by_category(records):
    totals = {}
    for category, amount in records:
        if not category:
            raise ValueError("missing category")
        if amount >= 0:
            totals[category] = totals.get(category, 0) + amount
    return totals`,
  "clean-scores": `import math
def clean_scores(scores):
    if not isinstance(scores, list):
        raise ValueError("expected list")
    return [round(min(100, max(0, x))) for x in scores
            if type(x) in (int, float) and (type(x) is int or math.isfinite(x))]`,
  "train-test-split": `import random
def split_indices(n, seed):
    if n < 2:
        raise ValueError("not enough rows")
    indices = list(range(n))
    random.Random(seed).shuffle(indices)
    size = max(1, n // 5)
    return indices[:-size], indices[-size:]`,
  "accuracy-at-threshold": `def accuracy(scores, labels, threshold):
    if not scores or len(scores) != len(labels):
        raise ValueError("invalid rows")
    return sum(int(value >= threshold) == label for value, label in zip(scores, labels)) / len(labels)`,
  "euler-step": `def euler_step(f, x, y, h):
    if h <= 0:
        raise ValueError("invalid step")
    return y + h * f(x, y)`,
  "binary-search": `def binary_search(values, target):
    low, high = 0, len(values) - 1
    while low <= high:
        middle = (low + high) // 2
        if values[middle] == target:
            return middle
        if values[middle] < target:
            low = middle + 1
        else:
            high = middle - 1
    raise ValueError("target not found")`,
};
