/* =========================================================
STANDARD CALCULATOR MODES
========================================================= */

let calculatorMode = "basic";

function setCalculatorMode(mode){

calculatorMode = mode;

document.querySelectorAll(".calculator-mode-btn")
    .forEach(btn => {
        btn.classList.remove("active");
    });

const activeButton = document.querySelector(
    `.calculator-mode-btn[onclick="setCalculatorMode('${mode}')"]`
);

if(activeButton){
    activeButton.classList.add("active");
}

renderCalculator();

}

/* =========================================================
STANDARD CALCULATOR
========================================================= */

let calculatorExpression = "";

function renderCalculator(){

const keypad = $("calculatorKeypad");

if(!keypad) return;

let buttons = [];

if(calculatorMode === "basic"){

    buttons = [
        ["C","clear"],
        ["⌫","backspace"],
        ["÷","operator"],
        ["×","operator"],

        ["7","number"],
        ["8","number"],
        ["9","number"],
        ["−","operator"],

        ["4","number"],
        ["5","number"],
        ["6","number"],
        ["+","operator"],

        ["1","number"],
        ["2","number"],
        ["3","number"],
        ["=","equals"],

        ["0","number"],
        [".","number"]
    ];

}else if(calculatorMode === "advanced"){

    buttons = [
        ["C","clear"],
        ["⌫","backspace"],
        ["÷","operator"],
        ["×","operator"],

        ["7","number"],
        ["8","number"],
        ["9","number"],
        ["−","operator"],

        ["4","number"],
        ["5","number"],
        ["6","number"],
        ["+","operator"],

        ["1","number"],
        ["2","number"],
        ["3","number"],
        ["=","equals"],

        ["0","number"],
        [".","number"],
        ["%","operator"],
        ["±","operator"]
    ];

}else{

    buttons = [
        ["C","clear"],
        ["⌫","backspace"],
        ["(","operator"],
        [")","operator"],

        ["sin","function"],
        ["cos","function"],
        ["tan","function"],
        ["√","function"],

        ["π","constant"],
        ["^","operator"],
        ["log","function"],
        ["ln","function"],

        ["7","number"],
        ["8","number"],
        ["9","number"],
        ["÷","operator"],

        ["4","number"],
        ["5","number"],
        ["6","number"],
        ["×","operator"],

        ["1","number"],
        ["2","number"],
        ["3","number"],
        ["−","operator"],

        ["0","number"],
        [".","number"],
        ["%","operator"],
        ["+","operator"],

        ["=","equals"]
    ];

}

keypad.innerHTML = buttons.map(([label,type]) => `
    <button
        type="button"
        class="calculator-key ${type}"
        onclick="calculatorPress('${label}')">
        ${label}
    </button>
`).join("");

updateCalculatorDisplay();

}

function calculatorPress(value){

const display = $("calculatorDisplay");

if(!display) return;

/* CLEAR */

if(value === "C"){

    calculatorExpression = "";

    updateCalculatorDisplay();

    return;
}


/* BACKSPACE */

if(value === "⌫"){

    calculatorExpression =
        calculatorExpression.slice(0,-1);

    updateCalculatorDisplay();

    return;
}


/* EQUALS */

if(value === "="){

    calculateExpression();

    return;
}


/* PLUS / MINUS */

if(value === "±"){

    if(calculatorExpression === ""){

        calculatorExpression = "−";

        updateCalculatorDisplay();

        return;
    }

    const match =
        calculatorExpression.match(/(\d*\.?\d+)$/);

    if(!match){

        updateCalculatorDisplay();

        return;
    }

    const number = match[1];

    const start =
        calculatorExpression.length - number.length;

    const before =
        calculatorExpression.slice(0,start);


    if(
        before === "−" ||
        before === "-"
    ){

        calculatorExpression = number;

    }else if(
        before.endsWith("−") ||
        before.endsWith("-") ||
        before.endsWith("+") ||
        before.endsWith("×") ||
        before.endsWith("÷")
    ){

        calculatorExpression =
            before + "(-" + number + ")";

    }else{

        calculatorExpression =
            before + "−" + number;
    }

    updateCalculatorDisplay();

    return;
}


/* PERCENT */

if(value === "%"){

    const match =
        calculatorExpression.match(/(-?\d*\.?\d+)$/);

    if(match){

        const number = match[1];

        calculatorExpression =
            calculatorExpression.slice(
                0,
                calculatorExpression.length - number.length
            ) +
            number + "%";
    }

    updateCalculatorDisplay();

    return;
}


/* SCIENTIFIC FUNCTIONS */

if(
    value === "sin" ||
    value === "cos" ||
    value === "tan" ||
    value === "log" ||
    value === "ln"
){

    if(
        calculatorExpression &&
        /[\dπ)]$/.test(calculatorExpression)
    ){

        calculatorExpression += "×";
    }

    calculatorExpression += value + "(";

    updateCalculatorDisplay();

    return;
}


/* SQUARE ROOT */

if(value === "√"){

    if(
        calculatorExpression &&
        /[\dπ)]$/.test(calculatorExpression)
    ){

        calculatorExpression += "×";
    }

    calculatorExpression += "√(";

    updateCalculatorDisplay();

    return;
}


/* PI */

if(value === "π"){

    if(
        calculatorExpression &&
        /[\d)]$/.test(calculatorExpression)
    ){

        calculatorExpression += "×";
    }

    calculatorExpression += "π";

    updateCalculatorDisplay();

    return;
}


/* OPEN PARENTHESIS */

if(value === "("){

    if(
        calculatorExpression &&
        /[\dπ)]$/.test(calculatorExpression)
    ){

        calculatorExpression += "×";
    }

    calculatorExpression += "(";

    updateCalculatorDisplay();

    return;
}


/* NORMAL BUTTON */

calculatorExpression += value;

updateCalculatorDisplay();

}

function updateCalculatorDisplay(){

const display = $("calculatorDisplay");

if(!display) return;

display.textContent =
    calculatorExpression || "0";

}

/* =========================================================
CALCULATE EXPRESSION
========================================================= */

function calculateExpression(){

try{

    let expression =
        calculatorExpression
            .replaceAll("×","*")
            .replaceAll("÷","/")
            .replaceAll("−","-")
            .replaceAll("^","**")
            .replaceAll("π","Math.PI");

    expression =
        expression
            .replaceAll("sin(","Math.sin(")
            .replaceAll("cos(","Math.cos(")
            .replaceAll("tan(","Math.tan(")
            .replaceAll("√(","Math.sqrt(")
            .replaceAll("log(","Math.log10(")
            .replaceAll("ln(","Math.log(");

    expression =
        expression.replace(
            /(-?\d*\.?\d+)%/g,
            "($1/100)"
        );

    let open =
        (expression.match(/\(/g) || []).length;

    let close =
        (expression.match(/\)/g) || []).length;

    while(open > close){

        expression += ")";

        close++;
    }

    if(!expression.trim()){

        return;
    }

    const result =
        Function(
            `"use strict"; return (${expression})`
        )();

    if(!Number.isFinite(result)){

        throw new Error("Invalid result");
    }

    calculatorExpression =
        String(result);

    updateCalculatorDisplay();

}catch(error){

    console.error(
        "Calculator error:",
        error
    );

    const display =
        $("calculatorDisplay");

    if(display){

        display.textContent =
            "Error";
    }
}

}

/* =========================================================
EV VS GAS
========================================================= */

function num(id){

    const element = $(id);

    if(!element) return 0;

    const value =
        parseFloat(element.value);

    return Number.isFinite(value)
        ? value
        : 0;
}


function calculateCars(){

    $("carResults").style.display = "block";


    /* =================================================
       INPUTS
    ================================================= */

    const evPrice =
        num("evPrice");

    const evConsumption =
        num("evConsumption");

    const homeCharge =
        Math.min(
            100,
            Math.max(
                0,
                num("homeCharge")
            )
        ) / 100;

    const homeElectricity =
        num("homeElectricity");

    const publicElectricity =
        num("publicElectricity");

    const evMaintenance =
        num("evMaintenance");

    const evInsurance =
        num("evInsurance");

    const evRegistration =
        num("evRegistration");


    const gasPrice =
        num("gasPrice");

    const gasConsumption =
        num("gasConsumption");

    const fuelPrice =
        num("fuelPrice");

    const gasMaintenance =
        num("gasMaintenance");

    const gasInsurance =
        num("gasInsurance");

    const gasRegistration =
        num("gasRegistration");

    const gasOther =
        num("gasOther");


    const distance =
        num("yearlyDistance");

    const growth =
        num("priceGrowth") / 100;

    const years =
        parseFloat(
            $("carYears").value
        );


    /* =================================================
       VALIDATION
    ================================================= */

    if(
        evPrice < 0 ||
        evConsumption <= 0 ||
        homeElectricity < 0 ||
        publicElectricity < 0 ||
        evMaintenance < 0 ||
        evInsurance < 0 ||
        evRegistration < 0 ||
        gasPrice < 0 ||
        gasConsumption <= 0 ||
        fuelPrice < 0 ||
        gasMaintenance < 0 ||
        gasInsurance < 0 ||
        gasRegistration < 0 ||
        gasOther < 0 ||
        distance <= 0 ||
        growth < 0 ||
        !Number.isFinite(years) ||
        years <= 0
    ){

        alert(
            "Please enter valid values."
        );

        $("carResults").style.display =
            "none";

        return;
    }


    /* =================================================
       YEARLY ENERGY / FUEL COST
    ================================================= */

    const evEnergyBase =
        (distance / 100) *
        evConsumption *
        (
            homeCharge *
            homeElectricity +

            (1 - homeCharge) *
            publicElectricity
        );


    const gasFuelBase =
        (distance / 100) *
        gasConsumption *
        fuelPrice;


    /* =================================================
       CALCULATION PERIOD
    ================================================= */

    const fullYears =
        Math.floor(years);

    const partialYear =
        years - fullYears;


    let evCumulative =
        evPrice;

    let gasCumulative =
        gasPrice;


    const rows = [];


    let breakEvenYear =
        null;


    /* =================================================
       FULL YEARS
    ================================================= */

    for(
        let year = 1;
        year <= fullYears;
        year++
    ){

        const multiplier =
            Math.pow(
                1 + growth,
                year - 1
            );


        const evEnergy =
            evEnergyBase *
            multiplier;


        const gasFuel =
            gasFuelBase *
            multiplier;


        const evYearCost =
            evEnergy +
            evMaintenance +
            evInsurance +
            evRegistration;


        const gasYearCost =
            gasFuel +
            gasMaintenance +
            gasInsurance +
            gasRegistration +
            gasOther;


        evCumulative +=
            evYearCost;

        gasCumulative +=
            gasYearCost;


        if(
            breakEvenYear === null &&
            evCumulative < gasCumulative
        ){

            breakEvenYear =
                year;
        }


        rows.push({

            year,

            ev:
                evCumulative,

            gas:
                gasCumulative,

            diff:
                Math.abs(
                    evCumulative -
                    gasCumulative
                ),

            winner:
                evCumulative < gasCumulative
                ? "⚡ Electric"
                :
                gasCumulative < evCumulative
                ? "⛽ Gasoline"
                :
                "🤝 Equal"

        });

    }


    /* =================================================
       PARTIAL FINAL YEAR
    ================================================= */

    if(partialYear > 0){

        const year =
            fullYears + 1;


        const multiplier =
            Math.pow(
                1 + growth,
                fullYears
            );


        const evEnergy =
            evEnergyBase *
            multiplier *
            partialYear;


        const gasFuel =
            gasFuelBase *
            multiplier *
            partialYear;


        const evYearCost =
            evEnergy +
            (
                evMaintenance +
                evInsurance +
                evRegistration
            ) *
            partialYear;


        const gasYearCost =
            gasFuel +
            (
                gasMaintenance +
                gasInsurance +
                gasRegistration +
                gasOther
            ) *
            partialYear;


        evCumulative +=
            evYearCost;

        gasCumulative +=
            gasYearCost;


        if(
            breakEvenYear === null &&
            evCumulative < gasCumulative
        ){

            breakEvenYear =
            fullYears + partialYear;
        }


        rows.push({

            year,

            ev:
                evCumulative,

            gas:
                gasCumulative,

            diff:
                Math.abs(
                    evCumulative -
                    gasCumulative
                ),

            winner:
                evCumulative < gasCumulative
                ? "⚡ Electric"
                :
                gasCumulative < evCumulative
                ? "⛽ Gasoline"
                :
                "🤝 Equal"

        });
    }


    /* =================================================
       FINAL TOTALS
    ================================================= */

    const evTotal =
        evCumulative;

    const gasTotal =
        gasCumulative;


    const savings =
        Math.abs(
            evTotal -
            gasTotal
        );


    const winner =
        evTotal < gasTotal
        ? "⚡ Electric car"
        :
        gasTotal < evTotal
        ? "⛽ Gasoline car"
        :
        "🤝 Almost equal";


    /* =================================================
       WINNER TEXT
    ================================================= */

    let winnerText;


    if(evTotal < gasTotal){

        winnerText =
            `The EV is estimated to save ${money(savings)} over ${decimal(years)} years.`;

    }else if(gasTotal < evTotal){

        winnerText =
            `The gasoline car is estimated to save ${money(savings)} over ${decimal(years)} years.`;

    }else{

        winnerText =
            "Both options have approximately the same estimated cost.";

    }


    $("carWinner").textContent =
        winner;

    $("carWinnerText").textContent =
        winnerText;


    /* =================================================
       MAIN RESULTS
    ================================================= */

    $("evTotalResult").textContent =
        money(evTotal);

    $("gasTotalResult").textContent =
        money(gasTotal);

    $("carSavings").textContent =
        money(savings);


    $("evEnergyResult").textContent =
        money(evEnergyBase);

    $("gasFuelResult").textContent =
        money(gasFuelBase);


    $("breakEven").textContent =
        breakEvenYear
        ? `${breakEvenYear} year${breakEvenYear === 1 ? "" : "s"}`
        : "Not reached";


    /* =================================================
       DECISION SCORE
    ================================================= */

    let score;


    if(evTotal === gasTotal){

        score = 50;

    }else{

        const cheaper =
            Math.min(
                evTotal,
                gasTotal
            );


        const expensive =
            Math.max(
                evTotal,
                gasTotal
            );


        const ratio =
            cheaper /
            expensive;


        score =
            Math.round(
                Math.min(
                    98,
                    Math.max(
                        52,
                        50 + (1 - ratio) * 150
                    )
                )
            );

    }


    $("carScore").textContent =
        score;


    $("carScoreText").textContent =
        score >= 85
        ? "Excellent value"
        :
        score >= 70
        ? "Strong value"
        :
        score >= 55
        ? "Worth considering"
        :
        "Needs more consideration";


    /* =================================================
       EXTRA RESULT SUMMARY
    ================================================= */

    const carResultSummary =
        $("carResultSummary");


    if(carResultSummary){

        carResultSummary.innerHTML = `

            <div
                style="
                    margin-top:16px;
                    padding:16px;
                    border-radius:14px;
                    background:var(--card-bg, rgba(127,127,127,.08));
                    border:1px solid var(--border, rgba(127,127,127,.18));
                "
            >

                <div
                    style="
                        font-weight:800;
                        margin-bottom:6px;
                    "
                >
                    💡 What this means
                </div>

                <div
                    style="
                        color:var(--muted);
                        line-height:1.6;
                    "
                >
                    ${
                        evTotal < gasTotal
                        ? `The EV becomes the cheaper option in this model, with estimated savings of ${money(savings)} over ${decimal(years)} years.`
                        :
                        gasTotal < evTotal
                        ? `The gasoline car remains cheaper in this model, with estimated savings of ${money(savings)} over ${decimal(years)} years.`
                        :
                        "The two vehicles have approximately the same estimated total cost."
                    }
                </div>

            </div>

        `;

    }


    /* =================================================
       RENDER
    ================================================= */

    renderCarChart(rows);

    renderCarTable(rows);


    $("carResults").scrollIntoView({

        behavior:
            "smooth",

        block:
            "start"

    });


    /* =================================================
       SAVE LAST RESULT
    ================================================= */

    localStorage.setItem(

        "lastCarResult",

        JSON.stringify({

            evTotal,

            gasTotal,

            savings,

            years

        })

    );

}

function renderCarChart(rows){

    const chart =
        $("carChart");

    if(!chart) return;

    chart.innerHTML = "";

    if(!rows.length) return;


    const max =
        Math.max(
            ...rows.map(
                x =>
                    Math.max(
                        x.ev,
                        x.gas
                    )
            )
        );

    rows.forEach(row => {

        const group =
            document.createElement("div");

        group.className =
            "bar-group";


        const bars =
            document.createElement("div");

        bars.className =
            "bars";


        const evBar =
            document.createElement("div");

        evBar.className =
            "bar";

        evBar.style.height =
            max > 0
            ? (row.ev / max * 100) + "%"
            : "0%";

        evBar.title =
            `EV: ${money(row.ev)}`;


        const gasBar =
            document.createElement("div");

        gasBar.className =
            "bar alt";

        gasBar.style.height =
            max > 0
            ? (row.gas / max * 100) + "%"
            : "0%";

        gasBar.title =
            `Gas: ${money(row.gas)}`;


        bars.appendChild(evBar);
        bars.appendChild(gasBar);


        const label =
            document.createElement("div");

        label.className =
            "bar-label";

        label.textContent =
            "Y" + row.year;


        group.appendChild(bars);
        group.appendChild(label);

        chart.appendChild(group);

    });

}

function renderCarTable(rows){

    const table =
        $("carTable");

    if(!table) return;

    table.innerHTML =
        rows.map(row => `

            <tr>

                <td>
                    ${row.year}
                </td>

                <td>
                    ${money(row.ev)}
                </td>

                <td>
                    ${money(row.gas)}
                </td>

                <td>
                    ${money(row.diff)}
                </td>

                <td>
                    ${row.winner}
                </td>

            </tr>

        `).join("");

}

/* =========================================================
GENERIC CALCULATORS
========================================================= */

let currentGenericType="";

function genericInput(
id,
label,
value,
step="0.01"
){

return `
    <div class="form-group">

        <label>${label}</label>

        <input
            id="${id}"
            type="number"
            value="${value}"
            step="${step}"
            min="0">

    </div>
`;

}

const configs={

savings:{
    icon:"💰",
    title:"Savings Calculator",
    description:"Estimate how your savings can grow over time.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gStart",
                "Starting savings (€)",
                1000
            )}

            ${genericInput(
                "gMonthly",
                "Monthly deposit (€)",
                300
            )}

            ${genericInput(
                "gRate",
                "Annual interest (%)",
                2.5
            )}

            ${genericInput(
                "gYears",
                "Years",
                5,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


investment:{
    icon:"📈",
    title:"Investment Calculator",
    description:"Estimate future value using compound growth.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gInitial",
                "Initial investment (€)",
                2000
            )}

            ${genericInput(
                "gMonthly",
                "Monthly contribution (€)",
                200
            )}

            ${genericInput(
                "gRate",
                "Expected annual return (%)",
                7
            )}

            ${genericInput(
                "gYears",
                "Years",
                10,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


loan:{
    icon:"🏦",
    title:"Loan Calculator",
    description:"Calculate monthly payment and total loan cost.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gLoan",
                "Loan amount (€)",
                10000
            )}

            ${genericInput(
                "gRate",
                "Annual interest (%)",
                6
            )}

            ${genericInput(
                "gYears",
                "Loan term (years)",
                5,
                "0.1"
            )}

            ${genericInput(
                "gDown",
                "Upfront payment (€)",
                0
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


pc:{
    icon:"💻",
    title:"PC Upgrade Calculator",
    description:"Compare upgrading your PC with buying a new system.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gUpgrade",
                "Upgrade cost (€)",
                500
            )}

            ${genericInput(
                "gNew",
                "New PC cost (€)",
                1500
            )}

            ${genericInput(
                "gYears",
                "Expected upgrade lifespan (years)",
                3,
                "0.1"
            )}

            ${genericInput(
                "gNewYears",
                "Expected new PC lifespan (years)",
                6,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


phone:{
    icon:"📱",
    title:"Phone Upgrade Calculator",
    description:"Compare keeping your current phone against upgrading.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gNew",
                "New phone price (€)",
                700
            )}

            ${genericInput(
                "gTrade",
                "Trade-in / resale value (€)",
                200
            )}

            ${genericInput(
                "gAge",
                "Current phone age (years)",
                3,
                "0.1"
            )}

            ${genericInput(
                "gYears",
                "Expected years with new phone",
                4,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


rent:{
    icon:"🏠",
    title:"Rent vs Buy Calculator",
    description:"Compare simplified long-term housing costs.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gRent",
                "Monthly rent (€)",
                600
            )}

            ${genericInput(
                "gHome",
                "Home purchase price (€)",
                100000
            )}

            ${genericInput(
                "gOwner",
                "Monthly ownership costs (€)",
                180
            )}

            ${genericInput(
                "gYears",
                "Comparison period (years)",
                10,
                "0.1"
            )}

            ${genericInput(
                "gFutureHome",
                "Estimated home value after period (€)",
                115000
            )}

            ${genericInput(
                "gRentGrowth",
                "Annual rent increase (%)",
                3,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


energy:{
    icon:"⚡",
    title:"Energy Cost Calculator",
    description:"Calculate the cost of running an appliance or device.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gWatts",
                "Device power (watts)",
                1000
            )}

            ${genericInput(
                "gHours",
                "Hours used per day",
                4,
                "0.1"
            )}

            ${genericInput(
                "gRate",
                "Electricity price (€ / kWh)",
                0.15
            )}

            ${genericInput(
                "gDays",
                "Days per year",
                365,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


purchase:{
    icon:"🛒",
    title:"Purchase Calculator",
    description:"Estimate the cost per use of something you want to buy.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gPrice",
                "Purchase price (€)",
                200
            )}

            ${genericInput(
                "gYears",
                "Expected years of use",
                3,
                "0.1"
            )}

            ${genericInput(
                "gUses",
                "Uses per week",
                3,
                "0.1"
            )}

            ${genericInput(
                "gResale",
                "Estimated resale value (€)",
                50
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


salary:{
    icon:"💼",
    title:"Salary Calculator",
    description:"Break down annual income into different time periods.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gSalary",
                "Monthly salary (€)",
                1500
            )}

            ${genericInput(
                "gWeeks",
                "Paid weeks per year",
                52,
                "0.1"
            )}

            ${genericInput(
                "gHours",
                "Working hours per week",
                40,
                "0.1"
            )}

            ${genericInput(
                "gDays",
                "Work days per week",
                5,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


solar:{
    icon:"☀️",
    title:"Solar Panel Calculator",
    description:"Estimate yearly solar generation and simple payback.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gKW",
                "System size (kW)",
                5,
                "0.1"
            )}

            ${genericInput(
                "gSun",
                "Sun hours equivalent per day",
                3.5,
                "0.1"
            )}

            ${genericInput(
                "gRate",
                "Electricity price (€ / kWh)",
                0.15
            )}

            ${genericInput(
                "gPrice",
                "System price (€)",
                6000
            )}

            ${genericInput(
                "gEfficiency",
                "Estimated efficiency (%)",
                85,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


heating:{
    icon:"🔥",
    title:"Heating Cost Calculator",
    description:"Estimate yearly heating energy costs.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gKwh",
                "Energy consumption (kWh / day)",
                35,
                "0.1"
            )}

            ${genericInput(
                "gDays",
                "Heating days per year",
                180,
                "0.1"
            )}

            ${genericInput(
                "gRate",
                "Energy price (€ / kWh)",
                0.15
            )}

            ${genericInput(
                "gGrowth",
                "Expected yearly price increase (%)",
                3,
                "0.1"
            )}

            ${genericInput(
                "gYears",
                "Years",
                5,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


ownership:{
    icon:"🚘",
    title:"Car Ownership Cost",
    description:"Estimate the true yearly and long-term cost of owning a car.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gPurchase",
                "Purchase price (€)",
                15000
            )}

            ${genericInput(
                "gResale",
                "Estimated resale value (€)",
                7000
            )}

            ${genericInput(
                "gEnergy",
                "Fuel / energy per year (€)",
                1200
            )}

            ${genericInput(
                "gMaintenance",
                "Maintenance per year (€)",
                700
            )}

            ${genericInput(
                "gInsurance",
                "Insurance per year (€)",
                450
            )}

            ${genericInput(
                "gRegistration",
                "Registration per year (€)",
                250
            )}

            ${genericInput(
                "gOther",
                "Other yearly costs (€)",
                200
            )}

            ${genericInput(
                "gYears",
                "Years of ownership",
                5,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


usednew:{
    icon:"🚙",
    title:"Used vs New Car",
    description:"Compare the estimated long-term cost of buying used or new.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gUsedPrice",
                "Used car price (€)",
                10000
            )}

            ${genericInput(
                "gNewPrice",
                "New car price (€)",
                22000
            )}

            ${genericInput(
                "gUsedMaintenance",
                "Used annual maintenance (€)",
                900
            )}

            ${genericInput(
                "gNewMaintenance",
                "New annual maintenance (€)",
                450
            )}

            ${genericInput(
                "gUsedInsurance",
                "Used annual insurance (€)",
                350
            )}

            ${genericInput(
                "gNewInsurance",
                "New annual insurance (€)",
                550
            )}

            ${genericInput(
                "gUsedResale",
                "Used resale value (€)",
                4500
            )}

            ${genericInput(
                "gNewResale",
                "New resale value (€)",
                11000
            )}

            ${genericInput(
                "gUsedYears",
                "Comparison period (years)",
                5,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


carrepair:{
    icon:"🛠️",
    title:"Car Repair vs Replace",
    description:"Compare repairing your current car with replacing it.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gRepairCost",
                "Repair cost (€)",
                2500
            )}

            ${genericInput(
                "gRepairYears",
                "Years after repair",
                2,
                "0.1"
            )}

            ${genericInput(
                "gCurrentAnnual",
                "Current yearly running cost (€)",
                1800
            )}

            ${genericInput(
                "gReplacementPrice",
                "Replacement price (€)",
                12000
            )}

            ${genericInput(
                "gReplacementYears",
                "Replacement lifespan (years)",
                5,
                "0.1"
            )}

            ${genericInput(
                "gReplacementAnnual",
                "Replacement yearly cost (€)",
                1400
            )}

            ${genericInput(
                "gReplacementResale",
                "Replacement resale value (€)",
                5000
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


taxi:{
    icon:"🚕",
    title:"Car vs Taxi",
    description:"Compare the yearly cost of owning a car with using taxis.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gTaxiTrips",
                "Taxi trips per week",
                5,
                "0.1"
            )}

            ${genericInput(
                "gTaxiTripCost",
                "Taxi cost per trip (€)",
                8
            )}

            ${genericInput(
                "gTaxiCarFixed",
                "Car fixed costs per year (€)",
                1200
            )}

            ${genericInput(
                "gTaxiCarKm",
                "Car cost per km (€)",
                0.12
            )}

            ${genericInput(
                "gTaxiKm",
                "Car km per year",
                12000,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


publictransport:{
    icon:"🚌",
    title:"Car vs Public Transport",
    description:"Compare yearly car costs with public transport.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gTransitPass",
                "Monthly public transport pass (€)",
                40
            )}

            ${genericInput(
                "gTransitOther",
                "Other yearly transport costs (€)",
                100
            )}

            ${genericInput(
                "gTransitCarFixed",
                "Car fixed costs per year (€)",
                1400
            )}

            ${genericInput(
                "gTransitCarKm",
                "Car cost per km (€)",
                0.14
            )}

            ${genericInput(
                "gTransitKm",
                "Car km per year",
                12000,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


creditcard:{
    icon:"💳",
    title:"Credit Card Cost",
    description:"Estimate how much interest you pay on a credit card balance.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gCCBalance",
                "Credit card balance (€)",
                3000
            )}

            ${genericInput(
                "gCCAPR",
                "Annual interest rate (%)",
                18
            )}

            ${genericInput(
                "gCCPayment",
                "Monthly payment (€)",
                100
            )}

            ${genericInput(
                "gCCFee",
                "Annual card fee (€)",
                0
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


debtpayoff:{
    icon:"💸",
    title:"Debt Payoff",
    description:"See how long it takes to pay off debt and how extra payments help.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gDebt",
                "Current debt (€)",
                5000
            )}

            ${genericInput(
                "gDebtAPR",
                "Annual interest rate (%)",
                8
            )}

            ${genericInput(
                "gDebtPayment",
                "Current monthly payment (€)",
                150
            )}

            ${genericInput(
                "gDebtExtra",
                "Extra monthly payment (€)",
                50
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


emergency:{
    icon:"🛟",
    title:"Emergency Fund",
    description:"Calculate your emergency savings target and how long it takes to reach it.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gEmergencyExpenses",
                "Essential monthly expenses (€)",
                1000
            )}

            ${genericInput(
                "gEmergencyMonths",
                "Target months",
                6,
                "0.1"
            )}

            ${genericInput(
                "gEmergencyCurrent",
                "Current emergency savings (€)",
                1500
            )}

            ${genericInput(
                "gEmergencyContribution",
                "Monthly contribution (€)",
                250
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


buysubscribe:{
    icon:"🔄",
    title:"Buy vs Subscribe",
    description:"Compare buying something once with paying a recurring subscription.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gBuyPrice",
                "Purchase price (€)",
                300
            )}

            ${genericInput(
                "gBuyResale",
                "Estimated resale value (€)",
                80
            )}

            ${genericInput(
                "gSubMonthly",
                "Subscription per month (€)",
                15
            )}

            ${genericInput(
                "gBuyYears",
                "Comparison period (years)",
                3,
                "0.1"
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
},


repairreplace:{
    icon:"🔧",
    title:"Repair vs Replace",
    description:"Compare repairing an item with replacing it.",
    html:`
        <div class="form-grid">

            ${genericInput(
                "gRRRepair",
                "Repair cost (€)",
                120
            )}

            ${genericInput(
                "gRRRepairYears",
                "Years after repair",
                2,
                "0.1"
            )}

            ${genericInput(
                "gRRRepairAnnual",
                "Annual cost after repair (€)",
                40
            )}

            ${genericInput(
                "gRRNew",
                "Replacement price (€)",
                500
            )}

            ${genericInput(
                "gRRNewYears",
                "Replacement lifespan (years)",
                5,
                "0.1"
            )}

            ${genericInput(
                "gRRNewAnnual",
                "Annual cost after replacement (€)",
                20
            )}

        </div>

        <div class="form-actions">

            <button
                class="btn btn-primary"
                onclick="calculateGeneric()">
                Calculate
            </button>

            <button
                class="btn btn-secondary"
                onclick="resetGeneric()">
                Reset
            </button>

        </div>
    `
}

};

/* =========================================================
GENERIC SETUP
========================================================= */

function setupGeneric(type){

currentGenericType=type;

const config=configs[type];

if(!config){

    return;
}

$("genericIcon").textContent=
    config.icon;

$("genericTitle").textContent=
    config.title;

$("genericDescription").textContent=
    config.description;

$("genericForm").innerHTML=
    config.html;

$("genericResult").classList.remove("active");

$("genericResult").innerHTML="";

}

/* =========================================================
GENERIC CALCULATIONS
========================================================= */

function calculateGeneric(){

const type=currentGenericType;

const result=$("genericResult");

if(!result) return;

let title="";
let text="";
let metrics=[];


/* =====================================================
   SAVINGS
===================================================== */

if(type==="savings"){

    const start =
        num("gStart");

    const monthly =
        num("gMonthly");

    const annualRate =
        num("gRate");

    const rate =
        annualRate / 100 / 12;

    const years =
        num("gYears");


    if(
        start < 0 ||
        monthly < 0 ||
        annualRate < 0 ||
        years <= 0
    ){

        showToast(
            "Please enter valid savings values."
        );

        return;
    }


    /* =================================================
       FUTURE VALUE
    ================================================= */

    let balance =
        start;


    const months =
        Math.max(
            0,
            Math.round(years * 12)
        );


    for(
        let i = 0;
        i < months;
        i++
    ){

        balance =
            balance * (1 + rate) +
            monthly;

    }


    /* =================================================
       CONTRIBUTIONS
    ================================================= */

    const contributed =
        start +
        monthly * months;


    const interest =
        Math.max(
            0,
            balance - contributed
        );


    /* =================================================
       AVERAGES
    ================================================= */

    const averageMonthlyGrowth =
        interest / Math.max(1, years * 12);

    const averageYearlyGrowth =
        interest / Math.max(1, years);


    /* =================================================
       GROWTH RATE
    ================================================= */

    const effectiveGrowth =
        contributed > 0
        ? (interest / contributed) * 100
        : 0;


    /* =================================================
       DECISION
    ================================================= */

    if(interest > 0){

        title =
            "💰 Your savings can grow.";

        text =
            `You could finish with ${money(balance)}, including about ${money(interest)} from interest over ${decimal(years)} years.`;

    }else{

        title =
            "💰 Your estimated savings.";

        text =
            `Most of your final balance comes from the money you contribute rather than interest.`;

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Final balance",
            money(balance)
        ],

        [
            "Your contributions",
            money(contributed)
        ],

        [
            "Estimated interest",
            money(interest)
        ],

        [
            "Monthly deposit",
            money(monthly)
        ],

        [
            "Average growth / year",
            money(averageYearlyGrowth)
        ],

        [
            "Average growth / month",
            money(averageMonthlyGrowth)
        ],

        [
            "Interest vs contributions",
            decimal(effectiveGrowth) + "%"
        ],

        [
            "Annual interest rate",
            decimal(annualRate) + "%"
        ],

        [
            "Savings period",
            decimal(years) + " years"
        ]

    ];
}


/* =====================================================
   INVESTMENT
===================================================== */

else if(type==="investment"){

    const initial =
        num("gInitial");

    const monthly =
        num("gMonthly");

    const annual =
        num("gRate");

    const years =
        num("gYears");


    if(
        initial < 0 ||
        monthly < 0 ||
        annual < 0 ||
        years <= 0
    ){

        showToast(
            "Please enter valid investment values."
        );

        return;
    }


    /* =================================================
       FUTURE VALUE
    ================================================= */

    const monthlyRate =
        annual / 100 / 12;


    const months =
        Math.max(
            0,
            Math.round(years * 12)
        );


    let balance =
        initial;


    for(
        let i = 0;
        i < months;
        i++
    ){

        balance =
            balance * (1 + monthlyRate) +
            monthly;

    }


    /* =================================================
       CONTRIBUTIONS
    ================================================= */

    const contributed =
        initial +
        monthly * months;


    const growth =
        Math.max(
            0,
            balance - contributed
        );


    /* =================================================
       GROWTH %
    ================================================= */

    const growthPercentage =
        contributed > 0
        ? (growth / contributed) * 100
        : 0;


    /* =================================================
       AVERAGE GROWTH
    ================================================= */

    const averageYearlyGrowth =
        growth / Math.max(
            1,
            years
        );


    const averageMonthlyGrowth =
        growth / Math.max(
            1,
            months
        );


    /* =================================================
       DECISION
    ================================================= */

    if(growth > 0){

        title =
            "📈 Your investment can grow significantly.";

        text =
            `The estimate reaches ${money(balance)}, with approximately ${money(growth)} coming from investment growth beyond your contributions.`;

    }else{

        title =
            "📈 Estimated future investment value.";

        text =
            "Based on the selected return and contribution schedule, most of the final value comes from your own contributions.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Future value",
            money(balance)
        ],

        [
            "Total contributed",
            money(contributed)
        ],

        [
            "Estimated growth",
            money(growth)
        ],

        [
            "Growth vs contributions",
            decimal(growthPercentage) + "%"
        ],

        [
            "Initial investment",
            money(initial)
        ],

        [
            "Monthly contribution",
            money(monthly)
        ],

        [
            "Average growth / year",
            money(averageYearlyGrowth)
        ],

        [
            "Average growth / month",
            money(averageMonthlyGrowth)
        ],

        [
            "Expected annual return",
            decimal(annual) + "%"
        ],

        [
            "Investment period",
            decimal(years) + " years"
        ]

    ];
}


/* =====================================================
   LOAN
===================================================== */

else if(type==="loan"){

    const amount =
        num("gLoan");

    const down =
        num("gDown");

    const annual =
        num("gRate");

    const years =
        num("gYears");


    if(
        amount < 0 ||
        down < 0 ||
        annual < 0 ||
        years <= 0 ||
        down > amount
    ){

        showToast(
            "Please enter valid loan values."
        );

        return;
    }


    /* =================================================
       LOAN AMOUNT
    ================================================= */

    const loan =
        Math.max(
            0,
            amount - down
        );


    const months =
        Math.max(
            1,
            Math.round(years * 12)
        );

    const rate =
        annual / 100 / 12;


    /* =================================================
       MONTHLY PAYMENT
    ================================================= */

    let payment = 0;


    if(loan > 0){

        if(rate === 0){

            payment =
                loan / months;

        }else{

            payment =
                loan *
                rate *
                Math.pow(1 + rate, months) /
                (
                    Math.pow(1 + rate, months) - 1
                );

        }

    }


    /* =================================================
       TOTAL COST
    ================================================= */

    const total =
        payment * months;


    const interest =
        Math.max(
            0,
            total - loan
        );


    const totalOutOfPocket =
        down + total;


    /* =================================================
       YEARLY / MONTHLY VIEW
    ================================================= */

    const yearlyPayments =
        payment * 12;


    const monthlyInterestAverage =
        months > 0
        ? interest / months
        : 0;


    /* =================================================
       DECISION
    ================================================= */

    if(loan === 0){

        title =
            "🏦 No financing needed.";

        text =
            `Your upfront payment covers the full purchase price of ${money(amount)}.`;


    }else if(rate === 0){

        title =
            "🏦 Interest-free loan estimate.";

        text =
            `Your estimated payment is ${money(payment)} per month with no interest added.`;


    }else if(interest > loan * 0.5){

        title =
            "⚠️ This loan is expensive.";

        text =
            `You would pay approximately ${money(interest)} in interest, which is a large part of the amount financed.`;


    }else if(interest > loan * 0.25){

        title =
            "🏦 A significant amount goes to interest.";

        text =
            `The loan would add approximately ${money(interest)} in interest over the selected term.`;


    }else{

        title =
            "🏦 Estimated loan cost.";

        text =
            `You would pay ${money(payment)} per month and approximately ${money(interest)} in interest over the loan term.`;

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Monthly payment",
            money(payment)
        ],

        [
            "Amount financed",
            money(loan)
        ],

        [
            "Down payment",
            money(down)
        ],

        [
            "Total loan payments",
            money(total)
        ],

        [
            "Total interest",
            money(interest)
        ],

        [
            "Total out-of-pocket",
            money(totalOutOfPocket)
        ],

        [
            "Average / month interest",
            money(monthlyInterestAverage)
        ],

        [
            "Payments / year",
            money(yearlyPayments)
        ],

        [
            "Interest rate",
            decimal(annual) + "%"
        ],

        [
            "Loan term",
            decimal(years) + " years"
        ]

    ];
}

/* =====================================================
   PC
===================================================== */

else if(type==="pc"){

    const upgrade =
        num("gUpgrade");

    const fresh =
        num("gNew");

    const upgradeYears =
        num("gYears");

    const newYears =
        num("gNewYears");


    if(
        upgrade < 0 ||
        fresh < 0 ||
        upgradeYears <= 0 ||
        newYears <= 0
    ){

        showToast(
            "Please enter valid values."
        );

        return;
    }


    /* =================================================
       YEARLY COST
    ================================================= */

    const upgradePerYear =
        upgrade / upgradeYears;

    const newPerYear =
        fresh / newYears;


    /* =================================================
       MONTHLY COST
    ================================================= */

    const upgradePerMonth =
        upgradePerYear / 12;

    const newPerMonth =
        newPerYear / 12;


    /* =================================================
   DIFFERENCE
================================================= */

const yearlyDifference =
    Math.abs(
        upgradePerYear -
        newPerYear
    );


    /* =================================================
       BEST OPTION
    ================================================= */

    if(upgradePerYear < newPerYear){

        title =
            "💻 Upgrading is cheaper per year.";

        text =
            `The upgrade costs about ${money(yearlyDifference)} less per year than buying a new PC.`;


    }else if(newPerYear < upgradePerYear){

        title =
            "🖥️ Buying a new PC is cheaper per year.";

        text =
            `Buying new costs about ${money(yearlyDifference)} less per year than the upgrade.`;


    }else{

        title =
            "🤝 Both options have a similar yearly cost.";

        text =
            "The estimated yearly cost is approximately the same for both options.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Upgrade / year",
            money(upgradePerYear)
        ],

        [
            "New PC / year",
            money(newPerYear)
        ],

        [
            "Upgrade / month",
            money(upgradePerMonth)
        ],

        [
            "New PC / month",
            money(newPerMonth)
        ],

        [
            "Upgrade cost",
            money(upgrade)
        ],

        [
            "New PC cost",
            money(fresh)
        ],

        [
            "Yearly difference",
            money(yearlyDifference)
        ],

        [
            "Upgrade lifespan",
            decimal(upgradeYears) + " years"
        ],

        [
            "New PC lifespan",
            decimal(newYears) + " years"
        ]

    ];
}


/* =====================================================
   PHONE
===================================================== */

else if(type==="phone"){

    const price =
        num("gNew");

    const trade =
        num("gTrade");

    const age =
        num("gAge");

    const years =
        num("gYears");


    /* =================================================
       VALIDATION
    ================================================= */

    if(
        price < 0 ||
        trade < 0 ||
        age < 0 ||
        years <= 0
    ){

        showToast(
            "Please enter valid phone values."
        );

        return;
    }


    /* =================================================
       NET UPGRADE COST
    ================================================= */

    const netCost =
        Math.max(
            0,
            price - trade
        );


    /* =================================================
       TRADE-IN SURPLUS
    ================================================= */

    const tradeSurplus =
        Math.max(
            0,
            trade - price
        );


    /* =================================================
       YEARLY COST
    ================================================= */

    const costPerYear =
        netCost / years;


    /* =================================================
       MONTHLY COST
    ================================================= */

    const costPerMonth =
        costPerYear / 12;


    /* =================================================
       CURRENT PHONE AGE
    ================================================= */

    const totalAgeAfterPeriod =
        age + years;


    /* =================================================
       VALUE OF TRADE-IN
    ================================================= */

    const tradeInPercent =
        price > 0
        ? (trade / price) * 100
        : 0;


    /* =================================================
       DECISION
    ================================================= */

    if(trade > price){

        title =
            "📱 Trade-in value exceeds the new phone price.";

        text =
            `Based on your inputs, the trade-in would cover the new phone and leave an estimated ${money(tradeSurplus)} surplus.`;

    }else if(netCost === 0){

        title =
            "📱 The trade-in fully covers the new phone.";

        text =
            `Your estimated trade-in value covers the entire ${money(price)} purchase price.`;

    }else if(costPerYear < 150){

        title =
            "📱 Upgrade looks relatively affordable.";

        text =
            `The estimated net upgrade cost is ${money(netCost)} over ${decimal(years)} years, or about ${money(costPerYear)} per year.`;

    }else if(costPerYear < 250){

        title =
            "📱 Upgrade looks reasonably affordable.";

        text =
            `The upgrade would cost about ${money(costPerYear)} per year after the trade-in.`;

    }else{

        title =
            "📱 Keeping your current phone may be better value.";

        text =
            `The upgrade would cost about ${money(costPerYear)} per year after the trade-in. Consider keeping your current phone if it still meets your needs.`;

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "New phone price",
            money(price)
        ],

        [
            "Trade-in value",
            money(trade)
        ],

        [
            "Net upgrade cost",
            money(netCost)
        ],

        [
            "Cost / year",
            money(costPerYear)
        ],

        [
            "Cost / month",
            money(costPerMonth)
        ],

        [
            "Trade-in coverage",
            decimal(tradeInPercent) + "%"
        ],

        [
            "Current phone age",
            decimal(age) + " years"
        ],

        [
            "Expected years with new phone",
            decimal(years) + " years"
        ],

        [
            "Age after comparison period",
            decimal(totalAgeAfterPeriod) + " years"
        ]

    ];
}


/* =====================================================
   RENT VS BUY
===================================================== */

else if(type==="rent"){

    const rent =
        num("gRent");

    const home =
        num("gHome");

    const owner =
        num("gOwner");

    const years =
        num("gYears");

    const future =
        num("gFutureHome");

    const growth =
        num("gRentGrowth") / 100;


    if(
        rent < 0 ||
        home < 0 ||
        owner < 0 ||
        years <= 0 ||
        future < 0 ||
        growth < 0
    ){

        showToast(
            "Please enter valid housing values."
        );

        return;
    }


    /* =================================================
       TOTAL RENT
    ================================================= */

    let totalRent =
        0;

    let currentRent =
        rent;


    for(
        let y = 0;
        y < Math.max(0, Math.round(years));
        y++
    ){

        totalRent +=
            currentRent * 12;

        currentRent *=
            1 + growth;
    }


    /* =================================================
       BUYING COST
    ================================================= */

    const ownershipCost =
        home +
        owner * 12 * years;


    const netOwnership =
        ownershipCost -
        future;


    /* =================================================
       DIFFERENCE
    ================================================= */

    const difference =
        Math.abs(
            totalRent -
            netOwnership
        );


    /* =================================================
       YEARLY COST
    ================================================= */

    const rentPerYear =
        totalRent / years;

    const ownershipPerYear =
        netOwnership / years;


    /* =================================================
       MONTHLY COST
    ================================================= */

    const rentPerMonth =
        rentPerYear / 12;

    const ownershipPerMonth =
        ownershipPerYear / 12;


    /* =================================================
       EFFECT OF RENT GROWTH
    ================================================= */

    const finalMonthlyRent =
        currentRent;


    /* =================================================
       DECISION
    ================================================= */

    if(netOwnership < totalRent){

        title =
            "🏠 Buying is the better value.";

        text =
            `Buying is estimated to cost about ${money(difference)} less over the selected period after accounting for the home's estimated value.`;

    }else if(totalRent < netOwnership){

        title =
            "🏠 Renting is the better value.";

        text =
            `Renting is estimated to cost about ${money(difference)} less over the selected period in this simplified comparison.`;

    }else{

        title =
            "🤝 Renting and buying cost about the same.";

        text =
            "Based on your inputs, both options have approximately the same estimated long-term cost.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Total rent",
            money(totalRent)
        ],

        [
            "Net buying cost",
            money(netOwnership)
        ],

        [
            "Difference",
            money(difference)
        ],

        [
            "Rent / year",
            money(rentPerYear)
        ],

        [
            "Buying / year",
            money(ownershipPerYear)
        ],

        [
            "Rent / month",
            money(rentPerMonth)
        ],

        [
            "Buying / month",
            money(ownershipPerMonth)
        ],

        [
            "Home purchase price",
            money(home)
        ],

        [
            "Ownership costs",
            money(owner * 12 * years)
        ],

        [
            "Estimated home value",
            money(future)
        ],

        [
            "Final monthly rent",
            money(finalMonthlyRent)
        ],

        [
            "Rent increase / year",
            decimal(growth * 100) + "%"
        ],

        [
            "Comparison period",
            decimal(years) + " years"
        ]

    ];
}


/* =====================================================
   ENERGY
===================================================== */

else if(type==="energy"){

    const watts =
        num("gWatts");

    const hours =
        num("gHours");

    const rate =
        num("gRate");

    const days =
        num("gDays");


    if(
        watts < 0 ||
        hours < 0 ||
        rate < 0 ||
        days <= 0 ||
        hours > 24
    ){

        showToast(
            "Please enter valid energy values."
        );

        return;
    }


    /* =================================================
       ENERGY USAGE
    ================================================= */

    const dailyKwh =
        watts / 1000 * hours;

    const yearlyKwh =
        dailyKwh * days;

    const monthlyKwh =
        yearlyKwh / 12;


    /* =================================================
       ENERGY COST
    ================================================= */

    const dailyCost =
        dailyKwh * rate;

    const yearlyCost =
        yearlyKwh * rate;

    const monthlyCost =
        yearlyCost / 12;


    /* =================================================
       COST / HOUR
    ================================================= */

    const hourlyCost =
        (watts / 1000) * rate;


    /* =================================================
       DECISION
    ================================================= */

    if(yearlyCost < 50){

        title =
            "⚡ Very low estimated running cost.";

        text =
            `At your selected usage, this device costs about ${money(monthlyCost)} per month to run.`;

    }else if(yearlyCost < 500){

        title =
            "⚡ Moderate estimated energy cost.";

        text =
            `This device costs about ${money(yearlyCost)} per year at the selected electricity price and usage.`;

    }else{

        title =
            "⚡ High estimated running cost.";

        text =
            `This device could cost about ${money(yearlyCost)} per year to run, so its energy use may be worth paying attention to.`;

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Daily cost",
            money(dailyCost)
        ],

        [
            "Monthly cost",
            money(monthlyCost)
        ],

        [
            "Yearly cost",
            money(yearlyCost)
        ],

        [
            "Cost / hour",
            money(hourlyCost)
        ],

        [
            "Daily energy",
            decimal(dailyKwh) + " kWh"
        ],

        [
            "Monthly energy",
            decimal(monthlyKwh) + " kWh"
        ],

        [
            "Yearly energy",
            decimal(yearlyKwh) + " kWh"
        ],

        [
            "Device power",
            decimal(watts) + " W"
        ],

        [
            "Daily usage",
            decimal(hours) + " hours"
        ],

        [
            "Electricity price",
            money(rate) + " / kWh"
        ]

    ];
}


/* =====================================================
   PURCHASE CALCULATOR
===================================================== */

else if(type==="purchase"){

    const price =
        num("gPrice");

    const years =
        num("gYears");

    const uses =
        num("gUses");

    const resale =
        num("gResale");


    if(
        price < 0 ||
        years <= 0 ||
        uses < 0 ||
        resale < 0
    ){

        showToast(
            "Please enter valid purchase values."
        );

        return;
    }


    const net =
        Math.max(
            0,
            price - resale
        );


    const totalUses =
        years *
        52 *
        uses;


    const perUse =
        totalUses > 0
        ? net / totalUses
        : 0;


    const yearlyCost =
        net / years;


    const monthlyCost =
        yearlyCost / 12;

    
    const monthlyUses =
        uses * 52 / 12;


    /* =================================================
       DECISION
    ================================================= */

    if(net === 0){

        title =
            "🛒 Your resale value covers the purchase.";

        text =
            "Based on your inputs, the estimated net cost of owning the item is €0.";

    }else if(perUse < 1){

        title =
            "🛒 Very low cost per use.";

       text =
    `At about €${decimal(perUse)} per use, this looks like strong value if you use it as often as planned.`;

    }else if(perUse < 5){

        title =
            "🛒 Reasonable cost per use.";

        text =
    `The item costs about €${decimal(perUse)} per use based on your expected usage.`;

    }else{

        title =
            "🛒 Cost per use is relatively high.";

        text =
    `At about €${decimal(perUse)} per use, the purchase makes more sense if you expect to use it frequently or keep it longer.`;
    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Cost per use",
            money(perUse)
        ],

        [
            "Net purchase cost",
            money(net)
        ],

        [
            "Purchase price",
            money(price)
        ],

        [
            "Resale value",
            money(resale)
        ],

        [
            "Estimated total uses",
            decimal(totalUses)
        ],

        [
            "Cost / year",
            money(yearlyCost)
        ],

        [
            "Cost / month",
            money(monthlyCost)
        ],

        [
            "Uses / month",
            decimal(monthlyUses)
        ],

        [
            "Years of use",
            decimal(years)
        ]

    ];
}


/* =====================================================
   SALARY
===================================================== */

else if(type==="salary"){

    const monthly =
        num("gSalary");

    const weeks =
        num("gWeeks");

    const hours =
        num("gHours");

    const days =
        num("gDays");


    if(
        monthly < 0 ||
        weeks <= 0 ||
        hours <= 0 ||
        days <= 0 ||
        days > 7
    ){

        showToast(
            "Please enter valid salary values."
        );

        return;
    }


    /* =================================================
       INCOME BREAKDOWN
    ================================================= */

    const annual =
        monthly * 12;

    const weekly =
        annual / weeks;

    const daily =
        weekly / days;

    const hourly =
        weekly / hours;


    /* =================================================
       WORKING HOURS
    ================================================= */

    const yearlyHours =
        hours * weeks;

    const monthlyHours =
        yearlyHours / 12;

    /* =================================================
       DECISION
    ================================================= */

    title =
        "💼 Your salary breakdown.";

    text =
        `Your estimated hourly income is ${money(hourly)} based on ${decimal(hours)} working hours per week.`;


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Monthly income",
            money(monthly)
        ],

        [
            "Yearly income",
            money(annual)
        ],

        [
            "Weekly income",
            money(weekly)
        ],

        [
            "Daily income",
            money(daily)
        ],

        [
            "Hourly income",
            money(hourly)
        ],

        [
            "Working hours / week",
            decimal(hours)
        ],

        [
            "Working hours / month",
            decimal(monthlyHours)
        ],

        [
            "Working hours / year",
            decimal(yearlyHours)
        ],

        [
            "Work days / week",
            decimal(days)
        ],

        [
            "Paid weeks / year",
            decimal(weeks)
        ]

    ];
}


/* =====================================================
   SOLAR
===================================================== */

else if(type==="solar"){

    const kw =
        num("gKW");

    const sun =
        num("gSun");

    const rate =
        num("gRate");

    const price =
        num("gPrice");

    const efficiency =
        num("gEfficiency") / 100;


    if(
        kw <= 0 ||
        sun < 0 ||
        rate < 0 ||
        price < 0 ||
        efficiency <= 0 ||
        efficiency > 1
    ){

        showToast(
            "Please enter valid solar values."
        );

        return;
    }


    /* =================================================
       YEARLY GENERATION
    ================================================= */

    const yearlyKwh =
        kw *
        sun *
        365 *
        efficiency;


    /* =================================================
       SAVINGS
    ================================================= */

    const yearlySavings =
        yearlyKwh *
        rate;

    const monthlySavings =
        yearlySavings / 12;

    const dailySavings =
        yearlySavings / 365;


    /* =================================================
       PAYBACK
    ================================================= */

    const payback =
        yearlySavings > 0
        ? price / yearlySavings
        : Infinity;


    /* =================================================
   10-YEAR NET SAVINGS
===================================================== */

const tenYearSavings =
    Math.max(
        0,
        yearlySavings * 10 - price
    );


/* =================================================
   DECISION
===================================================== */
    if(payback < 5){

        title =
            "☀️ Solar has a strong simple payback.";

        text =
            `At the selected assumptions, the system could recover its upfront cost in about ${decimal(payback)} years.`;

    }else if(payback < 10){

        title =
            "☀️ Solar may offer reasonable value.";

        text =
            `The estimated simple payback is about ${decimal(payback)} years.`;

    }else{

        title =
            "☀️ The simple payback is relatively long.";

        text =
            `The estimated payback is about ${decimal(payback)} years, so the upfront investment takes longer to recover.`;

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Yearly generation",
            decimal(yearlyKwh) + " kWh"
        ],

        [
            "Daily generation",
            decimal(yearlyKwh / 365) + " kWh"
        ],

        [
            "Yearly savings",
            money(yearlySavings)
        ],

        [
            "Monthly savings",
            money(monthlySavings)
        ],

        [
            "Daily savings",
            money(dailySavings)
        ],

        [
            "System price",
            money(price)
        ],

        [
            "Simple payback",
            Number.isFinite(payback)
            ? decimal(payback) + " years"
            : "—"
        ],

        [
            "10-year net savings",
            money(tenYearSavings)
        ],

        [
            "System size",
            decimal(kw) + " kW"
        ],

        [
            "Estimated efficiency",
            decimal(efficiency * 100) + "%"
        ],

        [
            "Electricity price",
            money(rate) + " / kWh"
        ]

    ];
}

/* =====================================================
   HEATING
===================================================== */

else if(type==="heating"){

    const kwh =
        num("gKwh");

    const days =
        num("gDays");

    const rate =
        num("gRate");

    const growth =
        num("gGrowth") / 100;

    const years =
        num("gYears");


    if(
        kwh < 0 ||
        days <= 0 ||
        rate < 0 ||
        growth < 0 ||
        years <= 0
    ){

        showToast(
            "Please enter valid heating values."
        );

        return;
    }


    /* =================================================
       FIRST-YEAR COST
    ================================================= */

    const yearlyBase =
        kwh *
        days *
        rate;


   /* =================================================
   TOTAL COST OVER PERIOD
  ================================================= */

const calculationYears =
    Math.max(
        0.1,
        years
    );

const fullYears =
    Math.floor(
        calculationYears
    );

const partialYear =
    calculationYears -
    fullYears;

let total =
    0;


/* Full years */

for(
    let y = 0;
    y < fullYears;
    y++
){

    total +=
        yearlyBase *
        Math.pow(
            1 + growth,
            y
        );

}


/* Partial final year */

if(partialYear > 0){

    total +=
        yearlyBase *
        Math.pow(
            1 + growth,
            fullYears
        ) *
        partialYear;

}


/* =================================================
   AVERAGES
================================================= */

    const firstYear =
        yearlyBase;

    const average =
    total / calculationYears;

    const monthlyFirstYear =
        firstYear / 12;

    const monthlyAverage =
        average / 12;


    /* =================================================
       FINAL-YEAR COST
   ================================================= */

    const finalYearCost =
        yearlyBase *
        Math.pow(
        1 + growth,
        Math.max(
            0,
        fullYears
       )
    );


    /* =================================================
       COST INCREASE
    ================================================= */

    const totalIncrease =
        Math.max(
            0,
            finalYearCost - firstYear
        );


    /* =================================================
       DECISION
    ================================================= */

    if(growth === 0){

        title =
            "🔥 Estimated heating cost.";

        text =
            `Your heating cost is estimated at ${money(firstYear)} per year, or about ${money(monthlyFirstYear)} per month.`;

    }else if(growth <= 0.03){

        title =
            "🔥 Heating cost looks relatively stable.";

        text =
            `Your first-year cost is about ${money(firstYear)}, with an estimated average of ${money(average)} per year over the selected period.`;

    }else{

        title =
            "🔥 Heating costs could rise significantly.";

        text =
            `Your first-year cost is about ${money(firstYear)}, but yearly price growth could raise the final-year cost to around ${money(finalYearCost)}.`;

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "First year",
            money(firstYear)
        ],

        [
            "Monthly first year",
            money(monthlyFirstYear)
        ],

        [
            "Total period",
            money(total)
        ],

        [
            "Average / year",
            money(average)
        ],

        [
            "Average / month",
            money(monthlyAverage)
        ],

        [
            "Final year",
            money(finalYearCost)
        ],

        [
            "Increase by final year",
            money(totalIncrease)
        ],

        [
            "Energy / day",
            decimal(kwh) + " kWh"
        ],

        [
            "Heating days / year",
            decimal(days)
        ],

        [
            "Energy price",
            money(rate) + " / kWh"
        ],

        [
            "Annual price growth",
            decimal(growth * 100) + "%"
        ],

        [
            "Period",
            decimal(years) + " years"
        ]

    ];
}

/* =====================================================
   CAR OWNERSHIP
===================================================== */

else if(type==="ownership"){

    const purchase =
        num("gPurchase");

    const resale =
        num("gResale");

    const energy =
        num("gEnergy");

    const maintenance =
        num("gMaintenance");

    const insurance =
        num("gInsurance");

    const registration =
        num("gRegistration");

    const other =
        num("gOther");

    const years =
        num("gYears");


    if(
        purchase < 0 ||
        resale < 0 ||
        energy < 0 ||
        maintenance < 0 ||
        insurance < 0 ||
        registration < 0 ||
        other < 0 ||
        years <= 0
    ){

        showToast(
            "Please enter valid car ownership values."
        );

        return;
    }


    /* =================================================
       YEARLY RUNNING COST
    ================================================= */

    const yearly =
        energy +
        maintenance +
        insurance +
        registration +
        other;


    /* =================================================
       TOTAL OWNERSHIP COST
    ================================================= */

    const total =
        purchase +
        yearly * years -
        resale;


    /* =================================================
       COST PER YEAR / MONTH
    ================================================= */

    const average =
        total / years;

    const monthly =
        average / 12;


    /* =================================================
       VALUE LOST TO DEPRECIATION
    ================================================= */

    const depreciation =
        Math.max(
            0,
            purchase - resale
        );


    /* =================================================
       RUNNING COST SHARE
    ================================================= */

    const runningCostTotal =
        yearly * years;

    const runningCostShare =
        total > 0
        ? (runningCostTotal / total) * 100
        : 0;


    /* =================================================
       DECISION
    ================================================= */

    if(total <= 0){

        title =
            "🚘 Estimated ownership cost is very low.";

        text =
            "After accounting for resale value, the estimated ownership cost is approximately €0 or less.";

    }else if(average < 3000){

        title =
            "🚘 Relatively low yearly ownership cost.";

        text =
            `The car is estimated to cost about ${money(average)} per year, or ${money(monthly)} per month to own.`;

    }else if(average < 6000){

        title =
            "🚘 Moderate yearly ownership cost.";

        text =
            `Your estimated ownership cost is about ${money(average)} per year after running costs and resale value.`;

    }else{

        title =
            "🚘 High yearly ownership cost.";

        text =
            `The car is estimated to cost about ${money(average)} per year, so its total ownership cost deserves careful consideration.`;

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Total ownership cost",
            money(total)
        ],

        [
            "Average / year",
            money(average)
        ],

        [
            "Average / month",
            money(monthly)
        ],

        [
            "Yearly running cost",
            money(yearly)
        ],

        [
            "Total running costs",
            money(runningCostTotal)
        ],

        [
            "Purchase price",
            money(purchase)
        ],

        [
            "Resale value",
            money(resale)
        ],

        [
            "Estimated depreciation",
            money(depreciation)
        ],

        [
            "Running cost share",
            decimal(runningCostShare) + "%"
        ],

        [
            "Ownership period",
            decimal(years) + " years"
        ]

    ];
}


/* =====================================================
   USED VS NEW
===================================================== */

else if(type==="usednew"){

    const years =
        num("gUsedYears");

    const usedPrice =
        num("gUsedPrice");

    const newPrice =
        num("gNewPrice");

    const usedMaintenance =
        num("gUsedMaintenance");

    const newMaintenance =
        num("gNewMaintenance");

    const usedInsurance =
        num("gUsedInsurance");

    const newInsurance =
        num("gNewInsurance");

    const usedResale =
        num("gUsedResale");

    const newResale =
        num("gNewResale");


    if(
        years <= 0 ||
        usedPrice < 0 ||
        newPrice < 0 ||
        usedMaintenance < 0 ||
        newMaintenance < 0 ||
        usedInsurance < 0 ||
        newInsurance < 0 ||
        usedResale < 0 ||
        newResale < 0
    ){

        showToast(
            "Please enter valid car values."
        );

        return;
    }


    /* =================================================
       TOTAL COST
    ================================================= */

    const used =
        usedPrice +
        (
            usedMaintenance +
            usedInsurance
        ) * years -
        usedResale;


    const fresh =
        newPrice +
        (
            newMaintenance +
            newInsurance
        ) * years -
        newResale;


    /* =================================================
       YEARLY / MONTHLY COST
    ================================================= */

    const usedPerYear =
        used / years;

    const newPerYear =
        fresh / years;

    const usedPerMonth =
        usedPerYear / 12;

    const newPerMonth =
        newPerYear / 12;


    /* =================================================
       DIFFERENCE
    ================================================= */

    const difference =
        Math.abs(
            used - fresh
        );


    const yearlyDifference =
        Math.abs(
            usedPerYear - newPerYear
        );


    /* =================================================
       DEPRECIATION
    ================================================= */

    const usedDepreciation =
        Math.max(
            0,
            usedPrice - usedResale
        );

    const newDepreciation =
        Math.max(
            0,
            newPrice - newResale
        );


    /* =================================================
       DECISION
    ================================================= */

    if(used < fresh){

        title =
            "🚙 The used car is the better value.";

        text =
            `The used car is estimated to save about ${money(difference)} over ${decimal(years)} years.`;

    }else if(fresh < used){

        title =
            "🚘 The new car is the better value.";

        text =
            `The new car is estimated to save about ${money(difference)} over ${decimal(years)} years.`;

    }else{

        title =
            "🤝 Both options have a similar estimated cost.";

        text =
            "Based on your inputs, the used and new car options cost approximately the same.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Used car total",
            money(used)
        ],

        [
            "New car total",
            money(fresh)
        ],

        [
            "Total difference",
            money(difference)
        ],

        [
            "Used / year",
            money(usedPerYear)
        ],

        [
            "New / year",
            money(newPerYear)
        ],

        [
            "Used / month",
            money(usedPerMonth)
        ],

        [
            "New / month",
            money(newPerMonth)
        ],

        [
            "Yearly difference",
            money(yearlyDifference)
        ],

        [
            "Used purchase price",
            money(usedPrice)
        ],

        [
            "New purchase price",
            money(newPrice)
        ],

        [
            "Used resale value",
            money(usedResale)
        ],

        [
            "New resale value",
            money(newResale)
        ],

        [
            "Used depreciation",
            money(usedDepreciation)
        ],

        [
            "New depreciation",
            money(newDepreciation)
        ],

        [
            "Comparison period",
            decimal(years) + " years"
        ]

    ];
}


/* =====================================================
   CAR REPAIR VS REPLACE
===================================================== */

else if(type==="carrepair"){

    const repair =
        num("gRepairCost");

    const repairYears =
        num("gRepairYears");

    const currentAnnual =
        num("gCurrentAnnual");

    const replacement =
        num("gReplacementPrice");

    const replacementYears =
        num("gReplacementYears");

    const replacementAnnual =
        num("gReplacementAnnual");

    const replacementResale =
        num("gReplacementResale");


    if(
        repair < 0 ||
        repairYears <= 0 ||
        currentAnnual < 0 ||
        replacement < 0 ||
        replacementYears <= 0 ||
        replacementAnnual < 0 ||
        replacementResale < 0
    ){

        showToast(
            "Please enter valid repair and replacement values."
        );

        return;
    }


    /* =================================================
       TOTAL COST
    ================================================= */

    const repairTotal =
        repair +
        currentAnnual * repairYears;


    const replaceTotal =
        replacement +
        replacementAnnual * replacementYears -
        replacementResale;


    /* =================================================
       YEARLY COST
    ================================================= */

    const repairPerYear =
        repairTotal / repairYears;


    const replacePerYear =
        replaceTotal / replacementYears;


    /* =================================================
       MONTHLY COST
    ================================================= */

    const repairPerMonth =
        repairPerYear / 12;


    const replacePerMonth =
        replacePerYear / 12;


    /* =================================================
       DIFFERENCE
    ================================================= */

    const yearlyDifference =
        Math.abs(
            repairPerYear -
            replacePerYear
        );


    const totalDifference =
        Math.abs(
            repairTotal -
            replaceTotal
        );


    /* =================================================
       DEPRECIATION / RESALE
    ================================================= */

    const replacementDepreciation =
        Math.max(
            0,
            replacement -
            replacementResale
        );


    /* =================================================
       DECISION
    ================================================= */

    if(repairPerYear < replacePerYear){

        title =
            "🛠️ Repair is the better value.";

        text =
            `Repairing is estimated to cost about ${money(yearlyDifference)} less per year over its expected period.`;

    }else if(replacePerYear < repairPerYear){

        title =
            "🚘 Replacement is the better value.";

        text =
            `Replacing is estimated to cost about ${money(yearlyDifference)} less per year over its expected period.`;

    }else{

        title =
            "🤝 Both options have a similar estimated cost.";

        text =
            "Based on your inputs, repairing and replacing have approximately the same yearly cost.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Repair total",
            money(repairTotal)
        ],

        [
            "Replacement total",
            money(replaceTotal)
        ],

        [
            "Repair / year",
            money(repairPerYear)
        ],

        [
            "Replacement / year",
            money(replacePerYear)
        ],

        [
            "Repair / month",
            money(repairPerMonth)
        ],

        [
            "Replacement / month",
            money(replacePerMonth)
        ],

        [
            "Yearly difference",
            money(yearlyDifference)
        ],

        [
            "Total difference",
            money(totalDifference)
        ],

        [
            "Repair cost",
            money(repair)
        ],

        [
            "Replacement price",
            money(replacement)
        ],

        [
            "Replacement resale",
            money(replacementResale)
        ],

        [
            "Replacement depreciation",
            money(replacementDepreciation)
        ],

        [
            "Repair period",
            decimal(repairYears) + " years"
        ],

        [
            "Replacement period",
            decimal(replacementYears) + " years"
        ]

    ];
}

/* =====================================================
   CAR VS TAXI
===================================================== */

else if(type==="taxi"){

    const trips =
        num("gTaxiTrips");

    const tripCost =
        num("gTaxiTripCost");

    const fixed =
        num("gTaxiCarFixed");

    const kmCost =
        num("gTaxiCarKm");

    const km =
        num("gTaxiKm");


    if(
        trips < 0 ||
        tripCost < 0 ||
        fixed < 0 ||
        kmCost < 0 ||
        km < 0
    ){

        showToast(
            "Please enter valid transport values."
        );

        return;
    }


    /* =================================================
       YEARLY COST
    ================================================= */

    const taxi =
        trips *
        52 *
        tripCost;


    const car =
        fixed +
        km * kmCost;


    /* =================================================
       MONTHLY COST
    ================================================= */

    const taxiPerMonth =
        taxi / 12;

    const carPerMonth =
        car / 12;


    /* =================================================
       DIFFERENCE
    ================================================= */

    const difference =
        Math.abs(
            taxi - car
        );

    /* =================================================
       TAXI USAGE
    ================================================= */

    const yearlyTrips =
        trips * 52;


    const monthlyTrips =
        yearlyTrips / 12;


    const taxiCostPerTrip =
        tripCost;


    /* =================================================
       CAR VARIABLE COST
    ================================================= */

    const variableCarCost =
        km * kmCost;


    /* =================================================
       DECISION
    ================================================= */

    if(car < taxi){

        title =
            "🚘 Owning the car is the better value.";

        text =
            `The car is estimated to save about ${money(difference)} per year compared with using taxis.`;

    }else if(taxi < car){

        title =
            "🚕 Using taxis is the better value.";

        text =
            `Taxis are estimated to save about ${money(difference)} per year compared with owning the car.`;

    }else{

        title =
            "🤝 Both options cost about the same.";

        text =
            "Based on your inputs, the estimated yearly costs are approximately equal.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Taxi / year",
            money(taxi)
        ],

        [
            "Car / year",
            money(car)
        ],

        [
            "Difference / year",
            money(difference)
        ],

        [
            "Taxi / month",
            money(taxiPerMonth)
        ],

        [
            "Car / month",
            money(carPerMonth)
        ],

        [
            "Taxi trips / year",
            decimal(yearlyTrips)
        ],

        [
            "Taxi trips / month",
            decimal(monthlyTrips)
        ],

        [
            "Taxi cost / trip",
            money(taxiCostPerTrip)
        ],

        [
            "Car fixed cost / year",
            money(fixed)
        ],

        [
            "Car variable cost / year",
            money(variableCarCost)
        ],

        [
            "Car cost / km",
            money(kmCost)
        ],

        [
            "Car km / year",
            decimal(km)
        ]

    ];
}

/* =====================================================
   CAR VS PUBLIC TRANSPORT
===================================================== */

else if(type==="publictransport"){

    const pass =
        num("gTransitPass");

    const other =
        num("gTransitOther");

    const fixed =
        num("gTransitCarFixed");

    const kmCost =
        num("gTransitCarKm");

    const km =
        num("gTransitKm");


    if(
        pass < 0 ||
        other < 0 ||
        fixed < 0 ||
        kmCost < 0 ||
        km < 0
    ){

        showToast(
            "Please enter valid transport values."
        );

        return;
    }


    /* =================================================
       YEARLY COST
    ================================================= */

    const transit =
        pass * 12 +
        other;


    const car =
        fixed +
        km * kmCost;


    /* =================================================
       MONTHLY COST
    ================================================= */

    const transitPerMonth =
        transit / 12;

    const carPerMonth =
        car / 12;


    /* =================================================
       DIFFERENCE
    ================================================= */

    const difference =
        Math.abs(
            transit - car
        );


    /* =================================================
       TRANSPORT COST BREAKDOWN
    ================================================= */

    const transitPassCost =
        pass * 12;

    const yearlyOtherTransit =
        other;

    const variableCarCost =
        km * kmCost;


    /* =================================================
       DISTANCE
    ================================================= */

    const yearlyKm =
        km;


    const monthlyKm =
        km / 12;


    /* =================================================
       DECISION
    ================================================= */

    if(transit < car){

        title =
            "🚌 Public transport is the better value.";

        text =
            `Public transport is estimated to save about ${money(difference)} per year compared with owning the car.`;

    }else if(car < transit){

        title =
            "🚘 The car is the better value.";

        text =
            `The car is estimated to save about ${money(difference)} per year compared with public transport.`;

    }else{

        title =
            "🤝 Both options cost about the same.";

        text =
            "Based on your inputs, the estimated yearly costs are approximately equal.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Public transport / year",
            money(transit)
        ],

        [
            "Car / year",
            money(car)
        ],

        [
            "Difference / year",
            money(difference)
        ],

        [
            "Public transport / month",
            money(transitPerMonth)
        ],

        [
            "Car / month",
            money(carPerMonth)
        ],

        [
            "Transit pass / year",
            money(transitPassCost)
        ],

        [
            "Other transit costs / year",
            money(yearlyOtherTransit)
        ],

        [
            "Car fixed cost / year",
            money(fixed)
        ],

        [
            "Car variable cost / year",
            money(variableCarCost)
        ],

        [
            "Car cost / km",
            money(kmCost)
        ],

        [
            "Car distance / year",
            decimal(yearlyKm) + " km"
        ],

        [
            "Car distance / month",
            decimal(monthlyKm) + " km"
        ]

    ];
}


/* =====================================================
   CREDIT CARD
===================================================== */

else if(type==="creditcard"){

    const balance =
        num("gCCBalance");

    const apr =
        num("gCCAPR") / 100;

    const payment =
        num("gCCPayment");

    const fee =
        num("gCCFee");


    if(
        balance < 0 ||
        apr < 0 ||
        payment < 0 ||
        fee < 0
    ){

        showToast(
            "Please enter valid credit card values."
        );

        return;
    }


    const rate =
        apr / 12;


    let remaining =
        balance;

    let interest =
        0;

    let months =
        0;


    /* =================================================
       NO BALANCE
    ================================================= */

    if(balance === 0){

        title =
            "💳 No credit card balance.";

        text =
            "There is currently no balance to repay.";

        metrics = [

            [
                "Current balance",
                money(0)
            ]

        ];


    /* =================================================
       NO PAYMENT
    ================================================= */

    }else if(payment <= 0){

        title =
            "⚠️ Monthly payment required.";

        text =
            "Enter a monthly payment greater than zero to estimate your payoff.";

        metrics = [

            [
                "Current balance",
                money(balance)
            ],

            [
                "Monthly payment",
                money(payment)
            ],

            [
                "Annual interest rate",
                decimal(apr * 100) + "%"
            ]

        ];


    /* =================================================
       PAYMENT TOO LOW
    ================================================= */

    }else if(
        rate > 0 &&
        payment <= remaining * rate
    ){

        const monthlyInterest =
            remaining * rate;


        title =
            "⚠️ Payment is too low.";

        text =
            `Your monthly payment of ${money(payment)} does not cover the estimated monthly interest of ${money(monthlyInterest)}.`;


        metrics = [

            [
                "Current balance",
                money(balance)
            ],

            [
                "Monthly interest",
                money(monthlyInterest)
            ],

            [
                "Monthly payment",
                money(payment)
            ],

            [
                "Annual interest rate",
                decimal(apr * 100) + "%"
            ]

        ];


    /* =================================================
       NORMAL REPAYMENT
    ================================================= */

    }else{

        while(
            remaining > 0.005 &&
            months < 1200
        ){

            const monthInterest =
                remaining * rate;

            interest +=
                monthInterest;

            remaining +=
                monthInterest;

            const paid =
                Math.min(
                    payment,
                    remaining
                );

            remaining -=
                paid;

            months++;
        }


        if(months >= 1200){

            title =
                "⚠️ Very long repayment period.";

            text =
                "With these settings, the balance would take an unusually long time to repay.";

            metrics = [

                [
                    "Current balance",
                    money(balance)
                ],

                [
                    "Monthly payment",
                    money(payment)
                ],

                [
                    "Annual interest rate",
                    decimal(apr * 100) + "%"
                ]

            ];


        }else{

            const fees =
                fee * (months / 12);


            const totalPaid =
                balance +
                interest +
                fees;


            const extraCost =
                interest +
                fees;


            const payoffYears =
                months / 12;


            const payoffMonths =
                months;


            /* =========================================
               DECISION
            ========================================= */

            if(extraCost > balance){

                title =
                    "💳 This balance is expensive to repay.";

                text =
                    `You could pay approximately ${money(extraCost)} in interest and fees before the balance is fully repaid.`;

            }else if(extraCost > balance * 0.25){

                title =
                    "💳 A significant amount goes to interest.";

                text =
                    `Interest and fees add approximately ${money(extraCost)} to the cost of repaying this balance.`;

            }else{

                title =
                    "💳 Estimated credit card repayment.";

                text =
                    `At ${money(payment)} per month, the balance could be repaid in about ${decimal(payoffYears)} years.`;

            }


            /* =========================================
               RESULTS
            ========================================= */

            metrics = [

                [
                    "Current balance",
                    money(balance)
                ],

                [
                    "Monthly payment",
                    money(payment)
                ],

                [
                    "Total interest",
                    money(interest)
                ],

                [
                    "Card fees",
                    money(fees)
                ],

                [
                    "Total extra cost",
                    money(extraCost)
                ],

                [
                    "Total paid",
                    money(totalPaid)
                ],

                [
                    "Payoff time",
                    decimal(payoffYears) + " years"
                ],

                [
                    "Payoff months",
                    decimal(payoffMonths)
                ],

                [
                    "Annual interest rate",
                    decimal(apr * 100) + "%"
                ]

            ];

        }
    }
}


/* =====================================================
   DEBT PAYOFF
===================================================== */

else if(type==="debtpayoff"){

    const debt =
        num("gDebt");

    const apr =
        num("gDebtAPR") / 100;

    const payment =
        num("gDebtPayment");

    const extra =
        num("gDebtExtra");


    if(
        debt < 0 ||
        apr < 0 ||
        payment < 0 ||
        extra < 0
    ){

        showToast(
            "Please enter valid debt values."
        );

        return;
    }


    const rate =
        apr / 12;


    function payoff(
        amount,
        monthlyPayment
    ){

        let remaining =
            amount;

        let interest =
            0;

        let months =
            0;


        if(amount <= 0){

            return {
                months: 0,
                interest: 0
            };
        }


        if(
            rate > 0 &&
            monthlyPayment <= remaining * rate
        ){

            return null;
        }


        while(
            remaining > 0.005 &&
            months < 1200
        ){

            const monthInterest =
                remaining * rate;

            interest +=
                monthInterest;

            remaining +=
                monthInterest;

            const paid =
                Math.min(
                    monthlyPayment,
                    remaining
                );

            remaining -=
                paid;

            months++;
        }


        return {
            months,
            interest
        };
    }


    const normal =
        payoff(
            debt,
            payment
        );


    const accelerated =
        payoff(
            debt,
            payment + extra
        );


    /* =================================================
       PAYMENT TOO LOW
    ================================================= */

    if(!normal){

        title =
            "⚠️ Monthly payment is too low.";

        text =
            "The payment does not cover the interest. Increase the monthly payment to reduce the balance.";

        metrics = [

            [
                "Current debt",
                money(debt)
            ],

            [
                "Monthly payment",
                money(payment)
            ],

            [
                "Annual interest rate",
                decimal(apr * 100) + "%"
            ]

        ];


    }else{

        const interestSaved =
            accelerated
            ? Math.max(
                0,
                normal.interest -
                accelerated.interest
            )
            : 0;


        const monthsSaved =
            accelerated
            ? Math.max(
                0,
                normal.months -
                accelerated.months
            )
            : 0;


        const normalYears =
            normal.months / 12;

        const acceleratedYears =
            accelerated
            ? accelerated.months / 12
            : 0;


        const normalTotal =
            debt +
            normal.interest;


        const acceleratedTotal =
            accelerated
            ? debt +
                accelerated.interest
            : normalTotal;


        /* =============================================
           DECISION
        ============================================= */

        if(extra > 0 && interestSaved > 0){

            title =
                "💸 Extra payments can save you money.";

            text =
                `An extra ${money(extra)} per month could save about ${money(interestSaved)} in interest and pay off the debt ${decimal(monthsSaved / 12)} years sooner.`;

        }else if(interestSaved > 0){

            title =
                "💸 Paying more each month reduces interest.";

            text =
                `A higher monthly payment would reduce both the repayment time and total interest paid.`;

        }else{

            title =
                "💸 Debt payoff estimate.";

            text =
                `At ${money(payment)} per month, the debt could be repaid in about ${decimal(normalYears)} years.`;

        }


        /* =============================================
           RESULTS
        ============================================= */

        metrics = [

            [
                "Current monthly payment",
                money(payment)
            ],

            [
                "Extra monthly payment",
                money(extra)
            ],

            [
                "Current payoff time",
                decimal(normalYears) + " years"
            ],

            [
                "With extra payment",
                accelerated
                ? decimal(acceleratedYears) + " years"
                : "—"
            ],

            [
                "Current interest",
                money(normal.interest)
            ],

            [
                "With extra interest",
                accelerated
                ? money(accelerated.interest)
                : "—"
            ],

            [
                "Interest saved",
                money(interestSaved)
            ],

            [
                "Current total paid",
                money(normalTotal)
            ],

            [
                "Total paid with extra",
                money(acceleratedTotal)
            ],

            [
                "Time saved",
                decimal(monthsSaved / 12) + " years"
            ],

            [
                "Annual interest rate",
                decimal(apr * 100) + "%"
            ]

        ];

    }
}

/* =====================================================
   EMERGENCY FUND
===================================================== */

else if(type==="emergency"){

    const expenses =
        num("gEmergencyExpenses");

    const monthsTarget =
        num("gEmergencyMonths");

    const current =
        num("gEmergencyCurrent");

    const contribution =
        num("gEmergencyContribution");


    if(
        expenses < 0 ||
        monthsTarget <= 0 ||
        current < 0 ||
        contribution < 0
    ){

        showToast(
            "Please enter valid emergency fund values."
        );

        return;
    }


    /* =================================================
       TARGET
    ================================================= */

    const target =
        expenses *
        monthsTarget;


    const needed =
        Math.max(
            0,
            target - current
        );


    const progress =
        target > 0
        ? Math.min(
            100,
            (current / target) * 100
        )
        : 0;


    /* =================================================
       TIME TO GOAL
    ================================================= */

    const months =
        needed <= 0
        ? 0
        : contribution > 0
        ? needed / contribution
        : Infinity;


    const yearsToGoal =
        Number.isFinite(months)
        ? months / 12
        : Infinity;


    const monthlyExpenses =
        expenses;


    /* =================================================
       DECISION
    ================================================= */

    if(needed <= 0){

        title =
            "🎉 Your emergency fund goal is reached.";

        text =
            `You have ${money(current)} saved, which covers about ${decimal(monthsTarget)} months of essential expenses.`;

    }else if(contribution <= 0){

        title =
            "🛟 You still need to build your emergency fund.";

        text =
            `You need ${money(needed)} more to reach your ${decimal(monthsTarget)}-month target.`;

    }else if(months <= 6){

        title =
            "🛟 You're on track to build your emergency fund.";

        text =
            `At ${money(contribution)} per month, you could reach your target in about ${decimal(months)} months.`;

    }else{

        title =
            "🛟 Your emergency fund will take some time to build.";

        text =
            `You need ${money(needed)} more, which would take about ${decimal(months)} months at your current contribution.`;

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Target fund",
            money(target)
        ],

        [
            "Current savings",
            money(current)
        ],

        [
            "Still needed",
            money(needed)
        ],

        [
            "Progress",
            decimal(progress) + "%"
        ],

        [
            "Monthly contribution",
            money(contribution)
        ],

        [
            "Target months",
            decimal(monthsTarget) + " months"
        ],

       [
            "Time to goal / years",
            Number.isFinite(yearsToGoal)
            ? decimal(yearsToGoal) + " years"
            : "—"
        ],

        [
            "Essential expenses / month",
            money(monthlyExpenses)
        ]

    ];
}

/* =====================================================
   BUY VS SUBSCRIBE
===================================================== */

else if(type==="buysubscribe"){

    const purchase =
        num("gBuyPrice");

    const resale =
        num("gBuyResale");

    const monthly =
        num("gSubMonthly");

    const years =
        num("gBuyYears");


    if(
        purchase < 0 ||
        resale < 0 ||
        monthly < 0 ||
        years <= 0
    ){

        showToast(
            "Please enter valid subscription values."
        );

        return;
    }


    /* =================================================
       BUYING COST
    ================================================= */

    const buy =
        Math.max(
            0,
            purchase - resale
        );


    /* =================================================
       SUBSCRIPTION COST
    ================================================= */

    const sub =
        monthly *
        12 *
        years;


    /* =================================================
       DIFFERENCE
    ================================================= */

    const difference =
        Math.abs(
            buy - sub
        );


    /* =================================================
       MONTHLY BUY COST
    ================================================= */

    const buyPerMonth =
        buy / (years * 12);


    /* =================================================
       MONTHLY SUBSCRIPTION
    ================================================= */

    const subscriptionPerMonth =
        monthly;


    /* =================================================
       BREAK-EVEN
    ================================================= */

    const breakEven =
        monthly > 0
        ? buy / monthly
        : Infinity;


    /* =================================================
       YEARLY COST
    ================================================= */

    const buyPerYear =
        buy / years;

    const subscriptionPerYear =
        monthly * 12;


    /* =================================================
       DECISION
    ================================================= */

    if(buy < sub){

        title =
            "🛒 Buying is the better value.";

        text =
            `Buying is estimated to save about ${money(difference)} over ${decimal(years)} years compared with subscribing.`;

    }else if(sub < buy){

        title =
            "🔄 Subscription is the better value.";

        text =
            `The subscription is estimated to save about ${money(difference)} over ${decimal(years)} years compared with buying.`;

    }else{

        title =
            "🤝 Buying and subscribing cost about the same.";

        text =
            "Based on your inputs, both options have approximately the same total cost over the selected period.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Buying total",
            money(buy)
        ],

        [
            "Subscription total",
            money(sub)
        ],

        [
            "Difference",
            money(difference)
        ],

        [
            "Buying / year",
            money(buyPerYear)
        ],

        [
            "Subscription / year",
            money(subscriptionPerYear)
        ],

        [
            "Buying / month",
            money(buyPerMonth)
        ],

        [
            "Subscription / month",
            money(subscriptionPerMonth)
        ],

        [
            "Break-even",
            Number.isFinite(breakEven)
            ? decimal(breakEven) + " months"
            : "No subscription cost"
        ],

        [
            "Comparison period",
            decimal(years) + " years"
        ],

        [
            "Resale value",
            money(resale)
        ]

    ];
}


/* =====================================================
   REPAIR VS REPLACE
===================================================== */

else if(type==="repairreplace"){

    const repair =
        num("gRRRepair");

    const repairYears =
        num("gRRRepairYears");

    const repairAnnual =
        num("gRRRepairAnnual");

    const replace =
        num("gRRNew");

    const replaceYears =
        num("gRRNewYears");

    const replaceAnnual =
        num("gRRNewAnnual");


    if(
        repair < 0 ||
        repairYears <= 0 ||
        repairAnnual < 0 ||
        replace < 0 ||
        replaceYears <= 0 ||
        replaceAnnual < 0
    ){

        showToast(
            "Please enter valid repair and replacement values."
        );

        return;
    }


    /* =================================================
       TOTAL COST
    ================================================= */

    const repairTotal =
        repair +
        repairAnnual * repairYears;

    const replaceTotal =
        replace +
        replaceAnnual * replaceYears;


    /* =================================================
       YEARLY COST
    ================================================= */

    const repairPerYear =
        repairTotal / repairYears;

    const replacePerYear =
        replaceTotal / replaceYears;


    /* =================================================
       MONTHLY COST
    ================================================= */

    const repairPerMonth =
        repairPerYear / 12;

    const replacePerMonth =
        replacePerYear / 12;


    /* =================================================
       DIFFERENCE
    ================================================= */

    const yearlyDifference =
        Math.abs(
            repairPerYear -
            replacePerYear
        );

    const totalDifference =
        Math.abs(
            repairTotal -
            replaceTotal
        );


    /* =================================================
       DECISION
    ================================================= */

    if(repairPerYear < replacePerYear){

        title =
            "🔧 Repair appears to be the better value.";

        text =
            `Repairing costs about ${money(yearlyDifference)} less per year over the selected period.`;

    }else if(replacePerYear < repairPerYear){

        title =
            "🆕 Replacement appears to be the better value.";

        text =
            `Replacing costs about ${money(yearlyDifference)} less per year over the selected period.`;

    }else{

        title =
            "🤝 Both options have a similar estimated cost.";

        text =
            "The estimated yearly cost is approximately the same for repairing and replacing.";

    }


    /* =================================================
       RESULTS
    ================================================= */

    metrics = [

        [
            "Repair / year",
            money(repairPerYear)
        ],

        [
            "Replacement / year",
            money(replacePerYear)
        ],

        [
            "Repair / month",
            money(repairPerMonth)
        ],

        [
            "Replacement / month",
            money(replacePerMonth)
        ],

        [
            "Repair total",
            money(repairTotal)
        ],

        [
            "Replacement total",
            money(replaceTotal)
        ],

        [
            "Yearly difference",
            money(yearlyDifference)
        ],

        [
            "Total difference",
            money(totalDifference)
        ],

        [
            "Repair period",
            decimal(repairYears) + " years"
        ],

        [
            "Replacement period",
            decimal(replaceYears) + " years"
        ]

    ];
}


/* =====================================================
   RESULT OUTPUT
===================================================== */

if(!metrics.length){

    title =
        "Unable to calculate";

    text =
        "Please check the values and try again.";

    metrics = [];

}


/* =====================================================
   SMART VERDICT
===================================================== */

let verdict = "";
let verdictClass = "result-neutral";


if(
    title.toLowerCase().includes("cheaper") ||
    title.toLowerCase().includes("save") ||
    title.toLowerCase().includes("affordable") ||
    title.toLowerCase().includes("low") ||
    title.toLowerCase().includes("growth") ||
    title.toLowerCase().includes("excellent") ||
    title.toLowerCase().includes("goal reached")
){

    verdict = "✅ Looks favorable";
    verdictClass = "result-positive";

}else if(
    title.toLowerCase().includes("consider") ||
    title.toLowerCase().includes("similar") ||
    title.toLowerCase().includes("reasonable") ||
    title.toLowerCase().includes("estimate") ||
    title.toLowerCase().includes("target")
){

    verdict = "⚠️ Worth considering";
    verdictClass = "result-warning";

}else if(
    title.toLowerCase().includes("high") ||
    title.toLowerCase().includes("too low") ||
    title.toLowerCase().includes("long") ||
    title.toLowerCase().includes("expensive")
){

    verdict = "❌ Needs caution";
    verdictClass = "result-negative";

}else{

    verdict = "ℹ️ Based on your inputs";
}


/* =====================================================
   MAIN RESULT
===================================================== */

const mainMetric =
    metrics.length
    ? metrics[0][1]
    : "—";


const extraMetrics =
    metrics.slice(1);


/* =====================================================
   RENDER RESULT
===================================================== */

result.innerHTML = `

    <div class="big-result">

        <div class="result-label">
            ${title}
        </div>

        <div class="number">
            ${mainMetric}
        </div>

        <div
            class="result-verdict ${verdictClass}"
            style="margin-top:12px"
        >
            ${verdict}
        </div>

        <p
            style="
                color:var(--muted);
                margin-top:12px;
                line-height:1.6;
            "
        >
            ${text}
        </p>

    </div>


    ${
        extraMetrics.length
        ? `
            <div
                class="result-section-title"
                style="
                    margin-top:22px;
                    margin-bottom:10px;
                    font-weight:700;
                "
            >
                📊 Breakdown
            </div>

            <div
                class="result-grid"
                style="margin-top:0"
            >

                ${extraMetrics.map(m => `

                    <div class="metric">

                        <span>
                            ${m[0]}
                        </span>

                        <strong>
                            ${m[1]}
                        </strong>

                    </div>

                `).join("")}

            </div>
        `
        : ""
    }

`;


result.classList.add("active");

result.scrollIntoView({
    behavior:"smooth",
    block:"start"
});

}


/* =========================================================
   RESET GENERIC
========================================================= */

function resetGeneric() {
  setupGeneric(currentGenericType);

  showToast("Reset complete");
}

function resetCars() {
  const defaults = {
    evPrice: 15000,
    evConsumption: 16,
    homeCharge: 80,
    homeElectricity: 0.15,
    publicElectricity: 0.40,
    evMaintenance: 350,
    evInsurance: 400,
    evRegistration: 150,
    gasPrice: 10000,
    gasConsumption: 7,
    fuelPrice: 1.60,
    gasMaintenance: 650,
    gasInsurance: 400,
    gasRegistration: 250,
    gasOther: 100,
    yearlyDistance: 15000,
    priceGrowth: 3,
    carYears: 10
  };

  for (const [id, value] of Object.entries(defaults)) {
    const input = document.getElementById(id);
    if (input) input.value = value;
  }

  const result = document.getElementById("carResults");
    if (result) {
    result.classList.remove("active");
    result.style.display = "none";
  }
}

window.resetCars = resetCars;
