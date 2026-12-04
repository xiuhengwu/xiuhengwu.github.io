const KOBE_IMG_MAP = {
	a: '<img src="./kobe/2.webp" alt="2">',
	b: '<img src="./kobe/4.webp" alt="4">',
	c: '<img src="./kobe/8.webp" alt="8">',
	d: '<img src="./kobe/24.webp" alt="24">',
	e: '<img src="./kobe/24.webp" alt="24">'
};

function unwrapParens(node) {
	while (node && node.isParenthesisNode) {
		node = node.content;
	}
	return node;
}

function getAstVisualDepth(node) {
	if (!node) return 0;
	if (node.isParenthesisNode) {
		return 1 + getAstVisualDepth(node.content);
	}
	if (node.isOperatorNode) {
		const childDepth = node.args.reduce((max, arg) => Math.max(max, getAstVisualDepth(arg)), 0);
		return node.fn === "divide" ? 1 + childDepth : childDepth;
	}
	return 0;
}

function renderAstNode(node) {
	if (!node) return "";

	if (node.isParenthesisNode) {
		const inner = renderAstNode(node.content);
		const depth = Math.min(Math.max(1 + getAstVisualDepth(node.content), 1), 10);
		return `<div class="bracket s${depth}"></div>${inner}<div class="bracket right s${depth}"></div>`;
	}

	if (node.isSymbolNode) {
		return KOBE_IMG_MAP[node.name] || node.name;
	}

	if (node.isConstantNode) {
		return String(node.value);
	}

	if (node.isOperatorNode) {
		if (node.fn === "divide") {
			const top = renderAstNode(unwrapParens(node.args[0]));
			const bottom = renderAstNode(unwrapParens(node.args[1]));
			return `<div class="frac"><span class="top">${top}</span><span class="symbol">/</span><span class="bottom">${bottom}</span></div>`;
		}
		if (node.fn === "pow") {
			const base = renderAstNode(node.args[0]);
			const exp = renderAstNode(unwrapParens(node.args[1]));
			return `${base}<sup>${exp}</sup>`;
		}
		if (node.fn === "unaryMinus") {
			return `-${renderAstNode(node.args[0])}`;
		}
		if (node.fn === "unaryPlus") {
			return `+${renderAstNode(node.args[0])}`;
		}
		const opMap = { add: "+", subtract: "-", multiply: "×" };
		const op = opMap[node.fn] || node.op;
		return `${renderAstNode(node.args[0])}${op}${renderAstNode(node.args[1])}`;
	}

	return node.toString();
}

function removeExtraParentheses(str) {
	return math.parse(str).toString({ parenthesis: "auto" });
}

function render(source, result_elem) {
	const clamp = (value, min, max) => Math.min(Math.max(value, min), max);
	const ast = math.parse(source);
	const maxDepth = getAstVisualDepth(ast);
	result_elem.style.setProperty("--f-size", `${clamp(Math.max(maxDepth, 2), 2, 5)}rem`);
	return renderAstNode(ast);
}

function copyExpressionToClickBoard(simplified_expr) {
	if (!navigator.clipboard) {
		document.querySelector("button.copy > .text-content").innerText = "孩子，你的浏览器不支持Clipboard API";
		return;
	}
	if (simplified_expr) {
		navigator.clipboard.writeText(simplified_expr.replaceAll("a", 2).replaceAll("b", 4).replaceAll("c", 8).replaceAll("d", 24).replaceAll("e", 24).replaceAll("^", "**")).then(() => {
			document.querySelector("button.copy > .text-content").innerText = "已复制";
		}).catch(() => {
			document.querySelector("button.copy > .text-content").innerText = "Man！无法访问剪贴板！";
		});
	}
}

document.addEventListener("DOMContentLoaded", () => {
	var simplified_expr;
	var result_elem = document.querySelector(".result");

	document.querySelector("#go").addEventListener("click", function () {
		let input_value = document.querySelector("#num-input").value;
		if (input_value == "" || input_value.includes(".")) {
			result_elem.innerHTML = `
            <h2 style="margin: 0">Man!</h2><br>
            <p>请输入一个整数！</p>
            `;
			return;
		}
		if (input_value.toString().length > 6) {
			document.querySelector(".warning").style.display = "block";
		} else {
			document.querySelector(".warning").style.display = "none";
		}
		let expr = mamba(input_value);
		console.log(expr.replaceAll("a", 2).replaceAll("b", 4).replaceAll("c", 8).replaceAll("d", 24).replaceAll("e", 24).replaceAll("^", "**"));
		simplified_expr = math.simplify(expr).toString();
		let unsolved_numbers = simplified_expr.match(/(?<!\^)\d+/g);
		if (unsolved_numbers) {
			unsolved_numbers.forEach((n) => {
				simplified_expr = simplified_expr.replace(n, "(" + mamba(n) + ")");
			});
		}
		simplified_expr = removeExtraParentheses(simplified_expr);
		simplified_expr = simplified_expr.replaceAll(" ", "");
		console.log(simplified_expr.replaceAll("a", 2).replaceAll("b", 4).replaceAll("c", 8).replaceAll("d", 24).replaceAll("e", 24).replaceAll("^", "**"));
		result_elem.innerHTML = render(simplified_expr, result_elem);
	});

	document.querySelector("button.copy").addEventListener("click", function () {
		try {
			copyExpressionToClickBoard(simplified_expr);
		} catch {
			alert("Unknown Error!");
		}
		setTimeout(() => {
			this.querySelector(".text-content").innerText = "复制曼巴表达式";
		}, 1500);
	
});

let coll = document.getElementsByClassName("collapsible");
for (let i = 0; i < coll.length; i++) {
	coll[i].addEventListener("click", function () {
		this.classList.toggle("active");
		var content = this.nextElementSibling;
		if (content.style.maxHeight) {
			content.style.maxHeight = null;
		} else {
			content.style.maxHeight = content.scrollHeight + "px";
		}
	});
}

document.querySelector(".dialog .close").addEventListener("click", function () {
	document.querySelector(".overlay").style.display = "none";
});
document.querySelector(".about").addEventListener("click", function () {
	document.querySelector(".overlay").style.display = "flex";
});

result_elem.innerHTML = `<p class="info">孩子，你可以开始输入了</p>`;});
