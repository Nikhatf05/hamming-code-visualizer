"use strict";

// G encodes a message using c = mG mod 2.
// Codeword positions are p1, p2, d1, p4, d2, d3, d4.
const G = [
  [1, 1, 1, 0, 0, 0, 0],
  [1, 0, 0, 1, 1, 0, 0],
  [0, 1, 0, 1, 0, 1, 0],
  [1, 1, 0, 1, 0, 0, 1]
];

// The H rows check parity groups with weights 1, 2, and 4.
const H = [
  [1, 0, 1, 0, 1, 0, 1],
  [0, 1, 1, 0, 0, 1, 1],
  [0, 0, 0, 1, 1, 1, 1]
];

const positions = [1, 2, 3, 4, 5, 6, 7];
const parityPositions = [1, 2, 4];
const dataPositions = [3, 5, 6, 7];
const checkLabels = ["s₁", "s₂", "s₄"];

const form = document.getElementById("calculator-form");
const messageInput = document.getElementById("message");
const errorInput = document.getElementById("error-position");
const stepContent = document.getElementById("step-content");
const stepCount = document.getElementById("step-count");
const backButton = document.getElementById("back");
const playButton = document.getElementById("play");
const nextButton = document.getElementById("next");
const timeline = document.getElementById("timeline");

let steps = [];
let currentStep = 0;
let timerId = null;

function xor(bits) {
  return bits.reduce((result, bit) => result ^ bit, 0);
}

function encode(message) {
  // One output bit for each column of G.
  return positions.map((_, column) => {
    const products = G.map((row, index) => message[index] * row[column]);
    return xor(products);
  });
}

function flipBit(word, position) {
  return word.map((bit, index) => {
    return index + 1 === position ? bit ^ 1 : bit;
  });
}

function getParityChecks(received) {
  return H.map((row, index) => {
    const checkedPositions = positions.filter(position => row[position - 1] === 1);
    const values = checkedPositions.map(position => received[position - 1]);

    return {
      label: checkLabels[index],
      positions: checkedPositions,
      values,
      result: xor(values)
    };
  });
}

function matrixHTML(matrix, name, rowLabels, activeRows = [], activeColumn = 0) {
  const headers = positions
    .map(position => `<th scope="col">${position}</th>`)
    .join("");

  const rows = matrix.map((row, rowIndex) => {
    const rowClass = activeRows.includes(rowIndex) ? "active-row" : "";
    const cells = row.map((bit, column) => {
      const cellClass = column + 1 === activeColumn ? "active-column" : "";
      return `<td class="${cellClass}">${bit}</td>`;
    }).join("");

    return `
      <tr class="${rowClass}">
        <th scope="row">${rowLabels[rowIndex]}</th>
        ${cells}
      </tr>`;
  }).join("");

  return `
    <table class="matrix" aria-label="${name}">
      <thead><tr><th scope="col">Bit</th>${headers}</tr></thead>
      <tbody>${rows}</tbody>
    </table>`;
}

function bitsHTML(word, { checked = [], flipped = 0, corrected = 0 } = {}) {
  const bits = word.map((bit, index) => {
    const position = index + 1;
    const classes = ["bit", parityPositions.includes(position) ? "parity" : "data"];

    if (checked.includes(position)) classes.push("checked-bit");
    if (position === flipped) classes.push("flipped");
    if (position === corrected) classes.push("corrected");

    return `
      <div>
        <small>${position}</small>
        <span class="${classes.join(" ")}">${bit}</span>
      </div>`;
  }).join("");

  return `<div class="bit-grid" aria-label="Bits in positions 1 to 7">${bits}</div>`;
}

function buildSteps(message, simulatedPosition) {
  const codeword = encode(message);
  const received = flipBit(codeword, simulatedPosition);
  const checks = getParityChecks(received);
  const syndrome = checks.map(check => check.result);

  // Syndrome rows are ordered s1, s2, s4, so their weights are 1, 2, 4.
  const errorPosition = syndrome.reduce((sum, bit, index) => {
    return sum + bit * parityPositions[index];
  }, 0);

  const corrected = flipBit(received, errorPosition);
  const decoded = dataPositions.map(position => corrected[position - 1]).join("");
  const selectedRows = G.map((_, index) => index)
    .filter(index => message[index] === 1);
  const rowExpression = selectedRows.map(index => G[index].join("")).join(" ⊕ ");

  const encoding = {
    title: "Encode with the generator matrix",
    content: `
      <p>Message <code>${message.join("")}</code> selects one row of G for each 1.
        XOR those rows to get the codeword.</p>
      ${matrixHTML(G, "Generator matrix G", ["d₁", "d₂", "d₃", "d₄"], selectedRows)}
      <p>${rowExpression
        ? `<code>${rowExpression} = ${codeword.join("")}</code>`
        : `All message bits are zero, so the codeword is <code>${codeword.join("")}</code>.`}</p>
      ${bitsHTML(codeword)}`
  };

  const transmission = {
    title: "Inspect the received word",
    content: `
      <p>${simulatedPosition
        ? `Bit ${simulatedPosition} changes from ${codeword[simulatedPosition - 1]}
           to ${received[simulatedPosition - 1]}.`
        : "All seven bits arrive as sent."}</p>
      <p>Received word <code>${received.join("")}</code></p>
      ${bitsHTML(received, { flipped: simulatedPosition })}`
  };

  const paritySteps = checks.map((check, index) => ({
    title: `Calculate parity check ${check.label}`,
    content: `
      <p>In this row of H, each 1 marks a received bit to include in the XOR.</p>
      ${matrixHTML(H, "Parity-check matrix H", checkLabels, [index])}
      <p>Check positions ${check.positions.join(", ")}.</p>
      ${bitsHTML(received, { checked: check.positions })}
      <p><code>${check.label} = ${check.values.join(" ⊕ ")} = ${check.result}</code></p>`
  }));

  const weightedSum = syndrome
    .map((bit, index) => `${bit} × ${parityPositions[index]}`)
    .join(" + ");

  const location = {
    title: "Read the syndrome",
    content: `
      <p>The three checks give <code>${syndrome.join("")}</code> in row order
        <strong>s₁, s₂, s₄</strong>.</p>
      <p><code>${weightedSum} = ${errorPosition}</code></p>
      <p>${errorPosition
        ? `The syndrome matches column ${errorPosition} of H. Flip bit ${errorPosition}.`
        : "All three checks pass. There is no bit to flip."}</p>
      ${matrixHTML(H, "Parity-check matrix H", checkLabels, [], errorPosition)}`
  };

  const correction = {
    title: "Correct the codeword and recover the message",
    content: `
      <p>${errorPosition
        ? `Flip bit ${errorPosition} from ${received[errorPosition - 1]}
           to ${corrected[errorPosition - 1]}.`
        : "Keep the received word because the syndrome is 000."}</p>
      <p>Corrected word <code>${corrected.join("")}</code></p>
      ${bitsHTML(corrected, { corrected: errorPosition })}
      <p>Read data positions 3, 5, 6, and 7 to recover <code>${decoded}</code>.</p>`
  };

  return [encoding, transmission, ...paritySteps, location, correction];
}

function renderStep() {
  const step = steps[currentStep];
  const lastStep = steps.length - 1;

  stepContent.innerHTML = `<h3>${step.title}</h3>${step.content}`;
  stepCount.textContent = `Step ${currentStep + 1} of ${steps.length}`;

  timeline.max = lastStep;
  timeline.value = currentStep;
  timeline.setAttribute("aria-valuetext", `Step ${currentStep + 1}: ${step.title}`);

  backButton.disabled = currentStep === 0;
  nextButton.disabled = currentStep === lastStep;

  if (timerId !== null) {
    playButton.textContent = "Pause";
  } else {
    playButton.textContent = currentStep === lastStep ? "Replay" : "Play";
  }
}

function pausePlayback() {
  clearInterval(timerId);
  timerId = null;
}

function goToStep(index) {
  pausePlayback();
  currentStep = index;
  renderStep();
}

function calculate() {
  pausePlayback();

  // The form validates the input before submitting.
  const message = Array.from(messageInput.value, Number);
  steps = buildSteps(message, Number(errorInput.value));
  currentStep = 0;
  renderStep();
}

form.addEventListener("submit", event => {
  event.preventDefault();
  calculate();
});

backButton.addEventListener("click", () => goToStep(currentStep - 1));
nextButton.addEventListener("click", () => goToStep(currentStep + 1));
timeline.addEventListener("input", () => goToStep(Number(timeline.value)));

playButton.addEventListener("click", () => {
  if (timerId !== null) {
    pausePlayback();
  } else {
    const lastStep = steps.length - 1;
    if (currentStep === lastStep) currentStep = 0;

    timerId = setInterval(() => {
      currentStep += 1;
      if (currentStep === lastStep) pausePlayback();
      renderStep();
    }, 3500);
  }

  renderStep();
});

calculate();