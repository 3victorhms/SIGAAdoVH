import { Lesson } from '@courseResources/sigaa-lesson-student';
import { NewsData, News } from '@courseResources/sigaa-news-student';
import { Parser } from '@helpers/sigaa-parser';
import { getCourseIdFromPostValues } from '@helpers/sigaa-course-id';
import { File } from '@resources/sigaa-file';
import { HTTP } from '@session/sigaa-http';
import { URL } from 'url';
import { SigaaForm, Page } from '@session/sigaa-page';
import { QuizData, Quiz } from '@attachments/sigaa-quiz-student';
import { HomeworkData, Homework } from '@attachments/sigaa-homework-student';
import { SigaaSurvey } from '@attachments/sigaa-survey-student';
import { CourseResourcesManagerFactory } from './sigaa-course-resources-manager-factory';
import { Exam } from '@courseResources/sigaa-exam-student';
import { Syllabus } from '@courseResources/sigaa-syllabus-student';
import { LessonParserFactory } from './sigaa-lesson-parser-factory';

import {
  GradeGroup,
  SubGradeArithmeticAverage,
  SubGradeSumOfGrades,
  SubGradeWeightedAverage
} from '@courseResources/sigaa-grades-student';

import {
  ForumData,
  CourseForum
} from '@courseResources/forum/sigaa-course-forum-student';

import {
  WebContent,
  WebContentData
} from '@attachments/sigaa-web-content-student';
import {
  AbsenceDay,
  AbsenceList
} from '@courseResources/sigaa-absence-list-student';

import {
  MemberList,
  Student,
  Teacher
} from '@courseResources/sigaa-member-list-student';

/**
 * @category Internal
 */
export interface CourseStudentData {
  id: string;
  title: string;
  code: string;
  numberOfStudents: number;
  period: string;
  schedule: string;
  /** Turma (ex.: "02"), quando a tabela tem a coluna "Turma". */
  classNumber?: string | null;
  /** Carga horária total (coluna "CH Total"), quando existe. */
  workload?: number | null;
  form: SigaaForm;
}

/**
 * Course in the student's view.
 * @category Public
 **/
export interface CourseStudent {
  /**
   * Single string indicating the course.
   *
   * String única indicando o curso.
   */
  readonly id: string;

  /**
   * Course title (Nome da turma).
   */
  readonly title: string;

  /**
   * Course name abbreviation.
   *
   * Código (abreviação) da turma.
   */
  readonly code: string;

  /**
   * Course Schedule.
   *
   * Horário das aulas.
   */
  readonly schedule: string;

  /**
   * Number of students, is 0 if the course of the period is not the current one.
   */
  readonly numberOfStudents: number;

  /**
   * Turma da disciplina (ex.: "02"), ou null se o SIGAA não mostrar.
   */
  readonly classNumber: string | null;

  /**
   * Carga horária total da disciplina (coluna "CH Total"), ou null.
   */
  readonly workload: number | null;

  /**
   * Course Semester.
   */
  readonly period: string;

  /**
   * Returns the list of lessons.
   */
  getLessons(): Promise<Lesson[]>;

  /**
   * Returns to the list of files provided by the teacher.
   */
  getFiles(): Promise<File[]>;

  /**
   * Returns the courses forum.
   */
  getForums(): Promise<CourseForum[]>;

  /**
   * Returns the courses news.
   */
  getNews(): Promise<News[]>;

  /**
   * Returns your absences.
   */
  getAbsence(): Promise<AbsenceList>;

  /**
   * Parse the side evaluation card and returns the name of each evaluation and the date if it has
   */
  getExamCalendar(): Promise<Exam[]>;

  /**
   * Returns the courses quizzes.
   */
  getQuizzes(): Promise<Quiz[]>;

  /**
   * Returns the course WebContent Array.
   */
  getWebContents(): Promise<WebContent[]>;

  /**
   * To do
   */
  getSurveys(): Promise<SigaaSurvey[]>;

  /**
   * Returns yours homework.
   */
  getHomeworks(): Promise<Homework[]>;

  /**
   * Get members object.
   */
  getMembers(): Promise<MemberList>;

  /**
   * Get grades array.
   */
  getGrades(): Promise<GradeGroup[]>;
  /** Formato da tabela de notas da última leitura (sem valores), para diagnóstico. */
  gradesTableShape: string[];
  /** Texto da coluna "Sit." na última leitura das notas (ex.: "APR"), se houver. */
  gradesSituation: string | undefined;
  /** Formato da tabela de docentes da última leitura (texto mascarado), para diagnóstico. */
  membersShape: string[];
  /** Formato da página do plano de curso da última leitura (só títulos), para diagnóstico. */
  syllabusShape: string[];

  /**
   * Get Syllabus (Plano de ensino).
   */
  getSyllabus(): Promise<Syllabus>;
}

/**
 * Course in the student's view.
 *
 * @category Internal
 **/
export class SigaaCourseStudent implements CourseStudent {
  /**
   * @inheritdoc
   */
  readonly title;

  /**
   * @inheritdoc
   */
  readonly code;

  /**
   * @inheritdoc
   */
  readonly numberOfStudents;

  /**
   * @inheritdoc
   */
  readonly schedule;

  /**
   * @inheritdoc
   */
  readonly id;

  /**
   * @inheritdoc
   */
  readonly period;

  /**
   * @inheritdoc
   */
  readonly classNumber: string | null;

  /**
   * @inheritdoc
   */
  readonly workload: number | null;

  private form;

  private resources;

  private lessonParser;

  currentPageCache?: Page;

  constructor(
    courseData: CourseStudentData,
    private http: HTTP,
    private parser: Parser,
    resourcesManagerFactory: CourseResourcesManagerFactory,
    lessonParserFactory: LessonParserFactory
  ) {
    this.id = courseData.id;
    this.title = courseData.title;
    this.code = courseData.code;
    this.numberOfStudents = courseData.numberOfStudents;
    this.period = courseData.period;
    this.schedule = courseData.schedule;
    this.classNumber = courseData.classNumber ?? null;
    this.workload = courseData.workload ?? null;
    this.form = courseData.form;

    this.resources = resourcesManagerFactory.createCourseResourcesManager(
      this.http,
      this
    );
    this.lessonParser = lessonParserFactory.createLessonParser(this.resources);
  }

  /**
   *
   */
  private currentCoursePage = 'Principal';

  /**
   * Request the course page using the course ID,
   * it is slower than requestCoursePageUsingForm,
   * but works if the form is invalid.
   * @returns Response page.
   */
  private async requestCoursePageUsingId() {
    // Never from cache: the forms of a cached list may have expired (JSF keeps few views).
    const page = await this.http.get('/sigaa/portais/discente/turmas.jsf', {
      noCache: true
    });
    if (page.statusCode !== 200)
      throw new Error('SIGAA: Unexpected courses page status code.');

    const table = page.$('.listagem');
    if (table.length === 0) {
      throw new Error('SIGAA: Unexpected courses page format.');
    }
    const rows = table.find('tbody > tr').toArray();
    const foundCourse = rows.some((row) => {
      const cellElements = page.$(row).find('td');
      if (cellElements.eq(0).hasClass('periodo')) return false;
      // The button column position varies between institutions
      const buttonOnClick = page.$(row).find('a[onclick]').last().attr('onclick');
      if (!buttonOnClick)
        throw new Error('SIGAA: Unexpected row format at courses page.');
      const form = page.parseJSFCLJS(buttonOnClick);
      if (
        getCourseIdFromPostValues(form.postValues) ===
        getCourseIdFromPostValues(this.form.postValues)
      ) {
        this.form = form;
        return true;
      }
    });
    if (!foundCourse) {
      throw new Error('SIGAA: Not found course with id:' + this.id);
    }
    return this.requestCoursePageUsingForm();
  }

  /**
   * Request the course page using the course POST Form,
   * it is faster than requestCoursePageUsingId,
   * but don`t works if the form is invalid or expired.
   */
  private async requestCoursePageUsingForm(useCache = true) {
    const page = await this.http.post(
      this.form.action.href,
      this.form.postValues,
      {
        shareSameRequest: true,
        noCache: !useCache
      }
    );
    if (page.statusCode === 200) {
      if (page.bodyDecoded.includes('Comportamento Inesperado!')) {
        throw new Error('SIGAA: Unexpected behavior on the course page.');
      }
      return page;
    } else {
      // Status and redirect path (no personal data) help to see what SIGAA did.
      const location = page.headers.location;
      const destino =
        typeof location === 'string'
          ? ' -> ' + location.replace(/^https?:\/\/[^/]+/, '').split('?')[0]
          : '';
      throw new Error(
        `SIGAA: Unexpected course page status code. (${page.statusCode}${destino})`
      );
    }
  }

  /**
   * Request the course page using requestCoursePageUsingForm,
   * fallback to requestCoursePageUsingId.
   * @returns Response page.
   */
  private async requestCoursePage(useCache = true): Promise<Page> {
    return this.requestCoursePageUsingForm(useCache).catch(() =>
      this.requestCoursePageUsingId()
    );
  }

  private verifyIfCoursePageIsValid(page: Page, buttonLabel: string): void {
    if (page.statusCode !== 200)
      throw new Error('SIGAA: Invalid course page status code.');

    let pageCourseCode: string | undefined;
    if (buttonLabel === 'Ver Notas') {
      pageCourseCode = this.parser
        .removeTagsHtml(page.$('#relatorio h3').html())
        .split(' - ')[0];
    } else {
      pageCourseCode = this.parser
        .removeTagsHtml(page.$('#linkCodigoTurma').html())
        .replace(/ -$/, '');
    }

    if (pageCourseCode !== this.code) {
      throw new Error(
        'SIGAA: Using the old page caused the change to the last accessed course instead of the requested course.'
      );
    }
  }

  /**
   * Receive the name of the side tab and load the tab page
   * @param buttonLabel
   * @param retry
   */
  private async getCourseSubMenu(
    buttonLabel: string,
    retry = true
  ): Promise<Page> {
    if (buttonLabel === this.currentCoursePage) {
      if (this.currentPageCache) return this.currentPageCache;
    }

    const page = await this.requestCoursePage(retry);

    const buttonElement = page
      .$('div.itemMenu')
      .toArray()
      .find(
        (buttonEl) =>
          this.parser.removeTagsHtml(page.$(buttonEl).html()) === buttonLabel
      );

    if (!buttonElement) {
      throw new Error('SIGAA: Course sub menu button not found.');
    }

    const buttonOnClick = page.$(buttonElement).parent().attr('onclick');
    if (!buttonOnClick)
      throw new Error(
        'SIGAA: Course sub menu button does not have the onclick event.'
      );

    const form = page.parseJSFCLJS(buttonOnClick);
    try {
      const pageResponse = await this.http.post(
        form.action.href,
        form.postValues
      );
      this.verifyIfCoursePageIsValid(pageResponse, buttonLabel);
      if (pageResponse.bodyDecoded.includes('Menu Turma Virtual')) {
        this.currentPageCache = pageResponse;
      }
      this.currentCoursePage = buttonLabel;
      return pageResponse;
    } catch (err) {
      if (retry) {
        this.currentPageCache = undefined;
        this.currentCoursePage = 'Principal';
        return this.getCourseSubMenu(buttonLabel, false);
      }
      throw err;
    }
  }

  /**
   * Receive the name of the card on the right of the page and return it
   * @param page
   * @param cardTitle
   */
  private async getRightSidebarCard(
    page: Page,
    cardTitle: string
  ): Promise<cheerio.Cheerio> {
    const titleElement = page
      .$('.rich-stglpanel-header.headerBloco')
      .toArray()
      .find((titleElement) => {
        return (
          this.parser.removeTagsHtml(page.$(titleElement).html()) === cardTitle
        );
      });
    if (!titleElement) {
      throw new Error('SIGAA: Course sidebar card not found.');
    } else {
      return page.$(titleElement).parent().parent();
    }
  }

  private static getLessonPageType(page: Page): 'list' | 'paged' | 'unknown' {
    if (
      page.$('#formAcoesTurma\\:visualizarAulasEmLista').length === 0 &&
      page.$('#formAcoesTurma\\:visualizarPaginadas').length === 1
    )
      return 'list';

    if (
      page.$('#formAcoesTurma\\:visualizarAulasEmLista').length === 1 &&
      page.$('#formAcoesTurma\\:visualizarPaginadas').length === 0
    )
      return 'paged';
    return 'unknown';
  }

  /**
   * @inheritdoc
   */
  async getLessons(): Promise<Lesson[]> {
    const pageLessonsOne = await this.getCourseSubMenu('Principal');
    let onclick;

    const pageLessonsOneType =
      SigaaCourseStudent.getLessonPageType(pageLessonsOne);

    if (pageLessonsOneType == 'list') {
      onclick = pageLessonsOne
        .$('#formAcoesTurma\\:linkExibirPaginados')
        .attr('onclick');
    }

    if (pageLessonsOneType == 'paged') {
      onclick = pageLessonsOne
        .$('#formAcoesTurma\\:linkExibirEmLista')
        .attr('onclick');
    }

    if (!onclick) throw new Error('SIGAA: Cannot find the lesson list toogle.');

    const form = pageLessonsOne.parseJSFCLJS(onclick);
    const pageLessonsTwo = await this.http.post(
      form.action.href,
      form.postValues
    );

    this.verifyIfCoursePageIsValid(pageLessonsTwo, 'Principal');

    const pageLessonsTwoType =
      SigaaCourseStudent.getLessonPageType(pageLessonsTwo);
    let pageLessonsPaged;
    let pageLessonsList;

    if (pageLessonsOneType == 'paged' && pageLessonsTwoType == 'list') {
      pageLessonsPaged = pageLessonsOne;
      pageLessonsList = pageLessonsTwo;
    } else if (pageLessonsOneType == 'list' && pageLessonsTwoType == 'paged') {
      pageLessonsPaged = pageLessonsTwo;
      pageLessonsList = pageLessonsOne;
    } else
      throw new Error('SIGAA: Lesson page types other than expected types.');

    this.lessonParser.parseLessonPages(pageLessonsList, pageLessonsPaged);
    return this.resources.lessons.instances;
  }

  /**
   * @inheritdoc
   */
  async getFiles(): Promise<File[]> {
    const page = await this.getCourseSubMenu('Arquivos');
    const table = page.$('.listing');
    const usedFilesId = [];
    if (table.length !== 0) {
      const rows = table.find('tr[class]').toArray();
      for (const row of rows) {
        const cells = page.$(row).children();
        const title = this.parser.removeTagsHtml(cells.first().html());
        const description = this.parser.removeTagsHtml(cells.eq(1).html());
        // The download button is usually in the 4th column, but look in the whole row
        const buttonOnclick =
          cells.eq(3).find('a[onclick]').attr('onclick') ||
          page.$(row).find('a[onclick]').last().attr('onclick');
        if (!buttonOnclick)
          throw new Error(
            'SIGAA: Button in the file table does not have the onclick event.'
          );

        const form = page.parseJSFCLJS(buttonOnclick);
        const values = form.postValues;
        const idKey = Object.keys(values).find((k) =>
          /^(id|idArquivo|id_arquivo)$/i.test(k)
        );
        const id = values['id'] || (idKey ? values[idKey] : undefined);
        const key = values['key'];
        let fileOptions;
        if (id && key) {
          fileOptions = { title, description, id, key, instanceIndentifier: id };
        } else {
          // Some SIGAA instances (e.g. CEFET-MG) only allow downloading through the form
          const fallbackId = id || `${title}|${description}`;
          fileOptions = {
            title,
            description,
            form,
            id: fallbackId,
            instanceIndentifier: fallbackId
          };
        }
        this.resources.files.upsert(fileOptions);
        usedFilesId.push(fileOptions.id);
      }
    }
    this.resources.files.keepOnly(usedFilesId);
    return this.resources.files.instances;
  }

  /**
   * @inheritdoc
   */
  async getForums(): Promise<CourseForum[]> {
    const page = await this.getCourseSubMenu('Fóruns');

    const table = page.$('.listing');
    const usedForumIds: string[] = [];
    if (table.length !== 0) {
      let forumsIdIndex = 0;
      const rows = table.find('tr[class]').toArray();
      for (const row of rows) {
        const cells = page.$(row).children();
        const titleElement = cells.first().find('a');
        const title = this.parser.removeTagsHtml(titleElement.html());
        const forumType = this.parser.removeTagsHtml(cells.eq(1).html());
        const numOfTopics = parseInt(
          this.parser.removeTagsHtml(cells.eq(2).html()),
          10
        );
        const author = this.parser.removeTagsHtml(cells.eq(3).html());
        const creationDate = this.parser.parseDates(
          this.parser.removeTagsHtml(cells.eq(4).html()),
          1
        )[0];
        const titleOnClick = titleElement.attr('onclick');
        if (!titleOnClick)
          throw new Error('SIGAA: Forum title does not have onclick event.');

        const form = page.parseJSFCLJS(titleOnClick);
        const id = forumsIdIndex;
        forumsIdIndex++;
        const forumOptions: ForumData = {
          title,
          id: id.toString(),
          instanceIndentifier: id.toString(),
          forumType,
          numOfTopics: numOfTopics,
          author,
          creationDate,
          form
        };
        this.resources.forums.upsert(forumOptions);
        usedForumIds.push(id.toString());
      }
    }
    this.resources.forums.keepOnly(usedForumIds);
    return this.resources.forums.instances;
  }

  /**
   * @inheritdoc
   */
  async getNews(): Promise<News[]> {
    const page = await this.getCourseSubMenu('Notícias');
    const table = page.$('.listing');
    const usedNewsId = [];
    if (table.length !== 0) {
      const rows = table.find('tr[class]').toArray();
      for (const row of rows) {
        const cell = page.$(row).children();
        const title = this.parser.removeTagsHtml(cell.first().html());

        const buttonElement = cell.eq(2).children().first();
        const buttonOnClick = buttonElement.attr('onclick');
        if (!buttonOnClick)
          throw new Error(
            'SIGAA: News onclick button does not have onclick event.'
          );

        const form = page.parseJSFCLJS(buttonOnClick);
        const id = form.postValues.id;
        const newsOptions: NewsData = {
          title,
          form,
          id,
          instanceIndentifier: id
        };
        this.resources.news.upsert(newsOptions);
        usedNewsId.push(id);
      }
    }
    this.resources.news.keepOnly(usedNewsId);
    return this.resources.news.instances;
  }

  /**
   * @inheritdoc
   */
  async getAbsence(): Promise<AbsenceList> {
    const page = await this.getCourseSubMenu('Frequência');
    const table = page.$('.listing');
    const absences: AbsenceDay[] = [];
    const notRegistered: Date[] = [];
    const rows = table.find('tr[class]').toArray();
    for (const row of rows) {
      const cells = page.$(row).children();
      const date = this.parser.removeTagsHtml(cells.first().html());
      const absenceString = this.parser.removeTagsHtml(cells.eq(1).html());
      let numOfAbsences;
      if (
        absenceString === 'Não Informada' ||
        absenceString === 'Não Registrada'
      ) {
        const d = this.parser.parseDates(date, 1)[0];
        if (d) notRegistered.push(d);
        continue;
      } else if (absenceString === '') {
        continue;
      } else if (absenceString === 'Presente') {
        numOfAbsences = 0;
      } else {
        numOfAbsences = parseInt(absenceString.replace(/\D/gm, ''), 10);
        if (isNaN(numOfAbsences)) continue;
      }
      absences.push({
        date: this.parser.parseDates(date, 1)[0],
        numOfAbsences
      });
    }
    const details = this.parser
      .removeTagsHtml(page.$('.botoes-show').html())
      .split('\n');

    let totalAbsences: number | undefined;
    let maxAbsences: number | null = null;
    const statistics: { label: string; value: string }[] = [];

    for (const detail of details) {
      const [label, ...value] = detail.split(':');
      if (value.length && label.trim() && value.join(':').trim()) {
        statistics.push({ label: label.trim(), value: value.join(':').trim() });
      }
      if (detail.includes('Total de Faltas')) {
        totalAbsences = parseInt(detail.replace(/\D/gm, ''), 10);
      } else if (detail.includes('Máximo de Faltas Permitido')) {
        maxAbsences = parseInt(detail.replace(/\D/gm, ''), 10);
      }
    }

    // CEFET-MG does not show the maximum number of absences allowed
    if (typeof totalAbsences !== 'number' || isNaN(totalAbsences))
      throw new Error('SIGAA: Invalid absence page format.');

    return {
      list: absences,
      totalAbsences,
      maxAbsences,
      notRegistered,
      statistics
    };
  }

  /**
   * Parse the side evaluation card and returns the name of each evaluation and the date if it has
   */
  async getExamCalendar(): Promise<Exam[]> {
    const page = await this.requestCoursePage();
    const card = await this.getRightSidebarCard(page, 'Avaliações');
    const examElements = card.find('li').toArray();
    const examList: Exam[] = [];
    const yearString = this.period.split('.')[0];
    for (const examElement of examElements) {
      const description = this.parser.removeTagsHtml(
        page.$(examElement).find('span.descricao').html()
      );
      const dateHtml = page.$(examElement).find('span.data').html();
      const dateString = this.parser.removeTagsHtml(dateHtml);
      let date;
      try {
        date = this.parser.parseDates(
          dateString,
          1,
          parseInt(yearString, 10)
        )[0];
      } catch (err) {
        try {
          date = this.parser.parseDates(dateString, 2)[0];
          // eslint-disable-next-line no-empty
        } catch (err) {}
      }

      examList.push({
        description,
        date
      });
    }
    return examList;
  }

  /**
   * @inheritdoc
   */
  async getQuizzes(): Promise<Quiz[]> {
    const page = await this.getCourseSubMenu('Questionários');

    const table = page.$('.listing');

    const usedQuizzesIds = [];
    if (table.length === 0) return [];
    const rows = table.find('tr[class]').toArray();

    for (const row of rows) {
      const cells = page.$(row).find('td');
      const title = this.parser.removeTagsHtml(cells.first().html());
      const startDate = this.parser.parseDates(
        this.parser.removeTagsHtml(cells.eq(1).html()),
        1
      )[0];
      const endDate = this.parser.parseDates(
        this.parser.removeTagsHtml(cells.eq(2).html()),
        1
      )[0];
      const buttonSendAnswersElement = cells.eq(3).find('a[onclick]');
      let formSendAnswers;
      if (buttonSendAnswersElement.length > 0) {
        const buttonOnclick = buttonSendAnswersElement.attr('onclick');
        if (!buttonOnclick)
          throw new Error(
            'SIGAA: quiz button onclick does not have onclick event.'
          );
        formSendAnswers = page.parseJSFCLJS(buttonOnclick);
      }
      const buttonViewAnswersSubmittedElement = cells.eq(4).find('a[onclick]');
      let formViewAnswersSubmitted;
      if (buttonViewAnswersSubmittedElement.length > 0) {
        const buttonOnclick = buttonViewAnswersSubmittedElement.attr('onclick');
        if (!buttonOnclick)
          throw new Error(
            'SIGAA: quiz button onclick does not have onclick event.'
          );
        formViewAnswersSubmitted = page.parseJSFCLJS(buttonOnclick);
      }
      const form = formSendAnswers || formViewAnswersSubmitted;
      let id;
      if (!form) {
        if (!this.resources.lessons.instances.length) {
          await this.getLessons();
        }
        const quiz = this.resources.quizzes.instances.find(
          (quiz) => quiz.title === title
        );
        if (quiz) {
          id = quiz.id;
        } else {
          throw new Error('SIGAA: Not found quiz by title.');
        }
      } else {
        id = form.postValues.id;
      }

      const quizOptions: QuizData = {
        title,
        startDate,
        endDate,
        id,
        instanceIndentifier: id,
        formSendAnswers,
        formViewAnswersSubmitted
      };
      this.resources.quizzes.upsert(quizOptions);
      usedQuizzesIds.push(id);
    }
    this.resources.quizzes.keepOnly(usedQuizzesIds);
    return this.resources.quizzes.instances;
  }

  /**
   * @inheritdoc
   */
  async getWebContents(): Promise<WebContent[]> {
    const page = await this.getCourseSubMenu('Conteúdo/Página web');

    const table = page.$('.listing');

    const usedWebContentsIds = [];
    if (table.length !== 0) {
      const rows = table.find('tr[class]').toArray();

      for (const row of rows) {
        const cells = page.$(row).find('td');
        const title = this.parser.removeTagsHtml(cells.first().html());
        const dateString = this.parser.removeTagsHtml(cells.eq(1).html());
        const date = this.parser.parseDates(dateString, 1)[0];
        const buttonOnclick = page
          .$(cells[2])
          .find('a[onclick]')
          .attr('onclick');

        if (!buttonOnclick)
          throw new Error(
            'SIGAA: Webcontent has button without onclick event.'
          );

        const form = page.parseJSFCLJS(buttonOnclick);
        const id = form.postValues.id;
        const webContentOptions: WebContentData = {
          title,
          date,
          form,
          id,
          instanceIndentifier: id
        };
        this.resources.webContents.upsert(webContentOptions);
        usedWebContentsIds.push(id);
      }
    }
    this.resources.webContents.keepOnly(usedWebContentsIds);
    return this.resources.webContents.instances;
  }

  /**
   * @inheritdoc
   */
  async getSurveys(): Promise<SigaaSurvey[]> {
    // TODO
    throw new Error('SIGAA: getSurveys not implemented.');
  }

  /**
   * @inheritdoc
   */
  async getHomeworks(): Promise<Homework[]> {
    const page = await this.getCourseSubMenu('Tarefas');
    const tables = page.$('.listing').toArray();
    if (!tables) return [];
    const usedHomeworksIds = [];
    for (const table of tables) {
      //If table title is 'Tarefas Em Grupo'
      const isGroupHomework =
        this.parser.removeTagsHtml(page.$(table).siblings('legend').html()) ===
        'Tarefas Em Grupo';

      const rows = page.$(table).find('tr[class]').toArray();

      for (let i = 0; i < rows.length; i += 2) {
        const cells = page.$(rows[i]).find('td');
        const cellDescription = page.$(rows[i + 1]).find('td');
        const title = this.parser.removeTagsHtml(cells.eq(1).html());
        const description = this.parser.removeTagsHtml(cellDescription.html());
        const date = this.parser.removeTagsHtml(cells.eq(2).html());
        const dates = this.parser.parseDates(date, 2);
        const haveGrade =
          this.parser.removeTagsHtml(cells.eq(3).html()) !== 'Não';
        // CEFET-MG: a primeira coluna tem um ícone quando a tarefa foi corrigida
        const corrected = cells.eq(0).find('img').length > 0;

        const buttonSendHomeworkElement = page.$(
          cells.eq(5).find('a[onclick]')
        );
        let formSendHomework;
        if (buttonSendHomeworkElement.length !== 0) {
          const onClick = buttonSendHomeworkElement.attr('onclick');
          if (!onClick)
            throw new Error(
              'SIGAA: Button send homework without onclick event.'
            );
          formSendHomework = page.parseJSFCLJS(onClick);
        }
        const buttonViewHomeworkSubmittedElement = page.$(
          cells.eq(6).find('a[onclick]')
        );
        let formViewHomeworkSubmitted;
        if (buttonViewHomeworkSubmittedElement.length !== 0) {
          const onClick = buttonViewHomeworkSubmittedElement.attr('onclick');
          if (!onClick)
            throw new Error(
              'SIGAA: Button view homework without onclick event.'
            );
          formViewHomeworkSubmitted = page.parseJSFCLJS(onClick);
        }
        const form = formSendHomework || formViewHomeworkSubmitted;
        let id: string | undefined;
        let instanceIndentifier: string | undefined;
        if (!form) {
          if (!this.resources.lessons.instances.length) {
            await this.getLessons();
          }

          const homeworkList = this.resources.homework.instances.filter(
            (homework) => homework.title === title
          );

          if (homeworkList.length > 1) {
            throw new Error(
              'SIGAA: There is more than one homework with same title and without id.'
            );
          } else if (homeworkList.length == 1) {
            id = homeworkList[0]._instanceIndentifier;
          } else {
            instanceIndentifier = '_' + title;
          }
        } else {
          id = form.postValues.id;
        }
        if (id) {
          instanceIndentifier = id;
        }
        if (instanceIndentifier) {
          const homeworkOptions: HomeworkData = {
            title,
            startDate: dates[0],
            endDate: dates[1],
            description,
            isGroupHomework,
            id,
            instanceIndentifier,
            formSendHomework,
            formViewHomeworkSubmitted,
            haveGrade,
            sent: formViewHomeworkSubmitted !== undefined,
            corrected
          };
          this.resources.homework.upsert(homeworkOptions);
          usedHomeworksIds.push(instanceIndentifier);
        }
      }
    }
    this.resources.homework.keepOnly(usedHomeworksIds);

    return this.resources.homework.instances;
  }

  /**
   * @inheritdoc
   */
  /** Formato da tabela de docentes da última leitura (texto mascarado), para diagnóstico. */
  membersShape: string[] = [];

  async getMembers(): Promise<MemberList> {
    const page = await this.getCourseSubMenu('Participantes');

    // Each table of members comes after (or inside) a fieldset whose legend says
    // who they are: "Professores"/"Alunos" in most SIGAAs, "Docentes"/"Discentes" in CEFET-MG
    const tables = page.$('table.participantes').toArray();
    const fieldsets = page.$('fieldset').toArray();
    let tableTeacher: cheerio.Element | undefined;
    let tableStudent: cheerio.Element | undefined;
    tables.forEach((table, index) => {
      const insideFieldset = page.$(table).closest('fieldset');
      const fieldset = insideFieldset.length
        ? insideFieldset
        : page.$(table).prevAll('fieldset').first().length
        ? page.$(table).prevAll('fieldset').first()
        : page.$(fieldsets[index]);
      const label = this.parser.removeTagsHtml(
        fieldset.find('legend').html() || fieldset.html() || ''
      );
      if (/Professores|Docentes/i.test(label)) tableTeacher = table;
      else if (/Alunos|Discentes/i.test(label)) tableStudent = table;
    });

    const parseMemberCells = (table: cheerio.Element) =>
      page
        .$(table)
        .find('td')
        .toArray()
        .filter((cell) => page.$(cell).find('em').length > 0)
        .map((cell) => {
          const html = page.$(cell).html() || '';
          const fields: Record<string, string> = {};
          const fieldRegex = /([^<>:]+):\s*(?:<(?!em\b)[^>]*>\s*)*<em>([\s\S]*?)<\/em>/g;
          let match;
          while ((match = fieldRegex.exec(html)) !== null) {
            const label = this.parser.removeTagsHtml(match[1]);
            fields[label] = this.parser.removeTagsHtml(match[2]);
          }

          const strong = page.$(cell).find('strong').first();
          let name = this.parser.removeTagsHtml(
            strong.clone().children().remove().end().html() || ''
          );
          if (!name)
            name = this.parser.removeTagsHtml(strong.find('a').first().html() || '');
          if (!name)
            name = this.parser.removeTagsHtml(page.$(cell).find('b').first().html() || '');

          if (!name) {
            // No CEFET-MG o nome do docente fica dentro de um comentário HTML:
            // <!-- <strong><a href="…">NOME</a></strong> -->
            const comment = html.match(/<!--[\s\S]*?<strong>[\s\S]*?<a\b[^>]*>([\s\S]*?)<\/a>[\s\S]*?-->/i);
            if (comment) name = this.parser.removeTagsHtml(comment[1]);
            if (!name) {
              const title = page.$(cell).find('img[title]').first().attr('title');
              if (title && !/^(enviar|mensagem|e-?mail)/i.test(title)) name = title.trim();
            }
          }

          const photoElement = page.$(cell).prev('td').find('img').first().length
            ? page.$(cell).prev('td').find('img').first()
            : page.$(cell).find('img').first();
          if (!name)
            name = photoElement.attr('title') || photoElement.attr('alt') || '';
          if (!name) {
            // Nome solto antes do primeiro campo (ex.: "NOME<br/>Departamento: <em>…</em>").
            const firstPart = html.split(/<br\s*\/?>|<em\b/i)[0];
            const text = this.parser.removeTagsHtml(firstPart).replace(/[^:]*:\s*$/, '').trim();
            if (text && !text.includes(':')) name = text;
          }

          let photoURL: URL | undefined;
          const photoHREF = photoElement.attr('src');
          if (photoHREF) {
            const url = new URL(photoHREF, page.url.href);
            if (!url.href.includes('no_picture.png')) photoURL = url;
          }
          return { name, fields, photoURL };
        });

    const field = (fields: Record<string, string>, ...labels: string[]) => {
      for (const label of labels) if (fields[label]) return fields[label];
      return undefined;
    };

    const maskHtml = (html: string) =>
      html
        .replace(/\s+/g, ' ')
        .replace(/(src|href|title|alt|onclick)="[^"]*"/g, '$1="…"')
        .replace(/>([^<]+)</g, (_m, text: string) => '>' + text.replace(/\p{L}/gu, 'a').replace(/\d/g, '9') + '<')
        .slice(0, 400);
    const firstTeacherCell = tableTeacher ? page.$(tableTeacher).find('td').toArray() : [];
    this.membersShape = [
      `tabelas .participantes: ${tables.length}; fieldsets: ${fieldsets.length}`,
      `docente (1ª linha, texto trocado por a/9): ${maskHtml(
        firstTeacherCell.length ? page.$(firstTeacherCell[0]).parent().html() || '' : '(nenhuma tabela de docentes)'
      )}`
    ];

    const teachers: Teacher[] = tableTeacher
      ? parseMemberCells(tableTeacher).map(({ name, fields, photoURL }) => {
          const teacher: Teacher = {
            name,
            username: field(fields, 'Usuário'),
            email: field(fields, 'E-mail', 'E-Mail'),
            department: field(fields, 'Departamento'),
            formation: field(fields, 'Formação')
          };
          if (photoURL) teacher.photoURL = photoURL;
          return teacher;
        })
      : [];

    const students: Student[] = tableStudent
      ? parseMemberCells(tableStudent).map(({ name, fields, photoURL }) => {
          let registrationDate: Date | undefined;
          const dateString = field(fields, 'Data Matrícula');
          if (dateString) {
            const [day, month, year] = dateString.split('-').map((n) => parseInt(n, 10));
            registrationDate = new Date(year, month - 1, day);
          }
          const student: Student = {
            name,
            username: field(fields, 'Usuário'),
            email: field(fields, 'E-mail', 'E-Mail'),
            registration: field(fields, 'Matrícula'),
            program: field(fields, 'Curso'),
            registrationDate
          };
          if (photoURL) student.photoURL = photoURL;
          return student;
        })
      : [];

    return {
      teachers,
      students
    };
  }

  /**
   * @inheritdoc
   */
  /** Formato da tabela de notas da última leitura (sem valores), para diagnóstico. */
  gradesTableShape: string[] = [];

  /** Texto da coluna "Sit." na última leitura das notas (ex.: "APR"), se houver. */
  gradesSituation: string | undefined;

  async getGrades(retry = true): Promise<GradeGroup[]> {
    try {
      const page = await this.getCourseSubMenu('Ver Notas', retry);
      const getPositionByCellColSpan = (
        ths: cheerio.Cheerio,
        cell: cheerio.Element
      ) => {
        let i = 0;
        for (const tr of ths.toArray()) {
          if (cell === tr) {
            return i;
          }
          i += parseInt(page.$(tr).attr('colspan') || '1', 10);
        }
        throw new Error('SIGAA: Invalid grade table.');
      };

      const removeCellsWithName = ['', 'Matrícula', 'Nome', 'Sit.', 'Faltas'];

      const table = page.$('table.tabelaRelatorio');
      if (table.length < 1)
        throw new Error('SIGAA: Received empty table on grade page.');

      const theadTrs = page.$('thead tr').toArray();
      const valueCells = page.$(table).find('tbody tr').children();
      if (valueCells.length === 0) {
        throw new Error('SIGAA: Page grades without grades.');
      }
      const grades: GradeGroup[] = [];

      const theadElements: cheerio.Cheerio[] = [];
      for (const theadTr of theadTrs) {
        theadElements.push(page.$(theadTr).find('th'));
      }

      // Formato da tabela, sem valores de nota, para o diagnóstico.
      const inputIds = page
        .$('input[id]')
        .toArray()
        .map((el) => page.$(el).attr('id') || '')
        .filter((id) => /^(tipoUnid|denAval|abrevAval|notaAval|pesoAval)/.test(id));
      this.gradesTableShape = [
        'cabeçalho: ' +
          theadElements
            .map((ths) =>
              ths
                .toArray()
                .map(
                  (th) =>
                    `${this.parser.removeTagsHtml(page.$(th).html()) || '·'}` +
                    `${page.$(th).attr('colspan') ? '[' + page.$(th).attr('colspan') + ']' : ''}` +
                    `${page.$(th).attr('id') ? '#' + page.$(th).attr('id') : ''}`
                )
                .join(' | ')
            )
            .join(' // '),
        `células na linha de notas: ${valueCells.length}`,
        'campos: ' +
          inputIds
            .map((id) =>
              id.startsWith('tipoUnid') ? `${id}=${page.$('#' + id).val()}` : id.replace(/_.*/, '_*')
            )
            .filter((v, k, a) => a.indexOf(v) === k)
            .join(', ')
      ];

      // Coluna "Sit." (situação final no SIGAA, ex.: APR, REP, REPF). Vazia ou "--" durante o ano.
      this.gradesSituation = undefined;
      theadElements[0].toArray().forEach((th) => {
        if (this.parser.removeTagsHtml(page.$(th).html()) !== 'Sit.') return;
        const text = this.parser
          .removeTagsHtml(valueCells.eq(getPositionByCellColSpan(theadElements[0], th)).html())
          .trim();
        if (text && !/^-+$/.test(text)) this.gradesSituation = text;
      });

      let unitIndex = -1;
      for (let i = 0; i < theadElements[0].length; i++) {
        const gradeGroupName = this.parser.removeTagsHtml(
          theadElements[0].eq(i).html()
        );
        if (removeCellsWithName.indexOf(gradeGroupName) !== -1) continue;
        unitIndex++;
        const index = getPositionByCellColSpan(
          theadElements[0],
          theadElements[0][i]
        );
        const theadElementColspan = parseInt(
          theadElements[0].eq(i).attr('colspan') || '1',
          10
        );
        let type:
          | 'weighted-average'
          | 'arithmetic-average'
          | 'sum-of-grades'
          | 'only-average';
        // O número do tipoUnid pode seguir a coluna (i) ou a unidade (sem Matrícula/Nome).
        // Sem nenhum dos dois e com várias colunas, é soma de notas (padrão do CEFET-MG).
        const gradeType =
          page.$(`#tipoUnid${i}`).val() ??
          page.$(`#tipoUnid${unitIndex}`).val() ??
          (theadElementColspan > 1 ? 'S' : undefined);
        switch (gradeType) {
          case 'P':
            type = 'weighted-average';
            break;
          case 'A':
            type = 'arithmetic-average';
            break;
          case 'S':
            type = 'sum-of-grades';
            break;
          default:
            type = 'only-average';
            break;
        }
        if (type === 'only-average' || theadElementColspan == 1) {
          const valueString = this.parser
            .removeTagsHtml(valueCells.eq(index).html())
            .replace(/,/g, '.');
          let value;
          if (valueString.length > 0) {
            value = parseFloat(valueString);
            // "--", "-" ou texto (ex.: APR) não são nota.
            if (isNaN(value)) value = undefined;
          }
          grades.push({
            name: gradeGroupName,
            value,
            type: 'only-average'
          });
        } else {
          const gradesSumOfGrades: SubGradeSumOfGrades[] = [];
          const gradesWeighted: SubGradeWeightedAverage[] = [];
          const gradesArithmetic: SubGradeArithmeticAverage[] = [];

          for (let j = index; j < index + theadElementColspan; j++) {
            const fullId = theadElements[1].eq(j).attr('id');
            if (!fullId) throw new Error('SIGAA: Grade without id.');
            const gradeId = fullId.slice(5);

            if (gradeId !== '') {
              const gradeName = page.$(`input#denAval_${gradeId}`).val();
              const gradeCode = page.$(`input#abrevAval_${gradeId}`).val();

              let value: number | undefined = parseFloat(
                this.parser
                  .removeTagsHtml(valueCells.eq(j).html())
                  .replace(/,/g, '.')
              );
              if (value === undefined || isNaN(value)) value = undefined;

              if (type === 'sum-of-grades') {
                const maxValue = parseFloat(
                  page.$(`input#notaAval_${gradeId}`).val()
                );
                gradesSumOfGrades.push({
                  name: gradeName,
                  code: gradeCode,
                  maxValue: isNaN(maxValue) ? (undefined as unknown as number) : maxValue,
                  value
                });
              } else if (type === 'weighted-average') {
                const gradeWeight = parseFloat(
                  page.$(`input#pesoAval_${gradeId}`).val()
                );
                gradesWeighted.push({
                  name: gradeName,
                  code: gradeCode,
                  weight: gradeWeight,
                  value
                });
              } else if (type === 'arithmetic-average') {
                gradesArithmetic.push({
                  name: gradeName,
                  code: gradeCode,
                  value
                });
              }
            } else {
              let average: number | undefined = parseFloat(
                this.parser
                  .removeTagsHtml(valueCells.eq(j).html())
                  .replace(/,/g, '.')
              );
              if (isNaN(average)) average = undefined;

              if (
                gradesSumOfGrades.length > 0 &&
                gradesWeighted.length > 0 &&
                gradesArithmetic.length > 0
              ) {
                throw new Error('SIGAA: Invalid grade type.');
              }
              if (type === 'sum-of-grades') {
                grades.push({
                  name: gradeGroupName,
                  value: average,
                  grades: gradesSumOfGrades,
                  type: 'sum-of-grades'
                });
              } else if (type === 'weighted-average') {
                grades.push({
                  name: gradeGroupName,
                  value: average,
                  grades: gradesWeighted,
                  type: 'weighted-average'
                });
              } else if (type === 'arithmetic-average') {
                grades.push({
                  name: gradeGroupName,
                  value: average,
                  grades: gradesArithmetic,
                  type: 'arithmetic-average'
                });
              }
            }
          }
        }
      }
      return grades;
    } catch (error) {
      if (retry) {
        return this.getGrades(false);
      } else {
        throw error;
      }
    }
  }

  /**
   * @inheritdoc
   */
  /** Formato da página do plano de curso da última leitura (só títulos), para diagnóstico. */
  syllabusShape: string[] = [];

  async getSyllabus(): Promise<Syllabus> {
    const page = await this.getCourseSubMenu('Plano de Ensino').catch((err) =>
      this.getCourseSubMenu('Plano de Curso').catch(() => {
        throw err;
      })
    );
    const tables = page.$('table.listagem').toArray();
    this.syllabusShape = [
      `tabelas .listagem: ${tables.length}; todas as tabelas: ${page.$('table').length}`,
      ...page
        .$('table')
        .toArray()
        .map((table) => {
          const caption = this.parser.removeTagsHtml(page.$(table).find('caption').first().html());
          const ths = page
            .$(table)
            .find('th')
            .toArray()
            .map((th) => this.parser.removeTagsHtml(page.$(th).html()).slice(0, 50))
            .filter((t) => t)
            .slice(0, 8);
          return `tabela${page.$(table).attr('class') ? '.' + page.$(table).attr('class') : ''} "${caption}" → ${
            page.$(table).find('tr').length
          } linhas; títulos: ${ths.join(' | ')}`;
        })
        .slice(0, 12),
      'outros títulos: ' +
        page
          .$('h2, h3, h4, legend, .titulo, caption')
          .toArray()
          .map((el) => this.parser.removeTagsHtml(page.$(el).html()).slice(0, 50))
          .filter((t, k, a) => t && a.indexOf(t) === k)
          .slice(0, 15)
          .join(' | '),
      `aviso na página: "${this.parser
        .removeTagsHtml(page.$('#painel-erros, .info, .alert, .mensagem').first().html())
        .slice(0, 120)}"`
    ];

    const response: Syllabus = {
      schedule: [],
      evaluations: [],
      basicReferences: [],
      supplementaryReferences: []
    };
    for (const table of tables) {
      const titleElement = page.$(table).find('caption');
      const title = this.parser.removeTagsHtml(titleElement.html());

      const rows = page.$(table).children('tbody').children('tr').toArray();
      switch (title) {
        case 'Metodologia de Ensino e Avaliação': {
          for (const row of rows) {
            const rowBodyElement = page.$(row).children('td');
            const body = this.parser.removeTagsHtmlKeepingEmphasis(
              rowBodyElement.html()
            );
            const rowFieldElement = page.$(row).children('th');

            const rowField = this.parser.removeTagsHtml(rowFieldElement.html());
            if (rowField === 'Metodologia:') {
              response.methods = body;
            } else if (
              rowField === 'Procedimentos de Avaliação da Aprendizagem:'
            ) {
              response.assessmentProcedures = body;
            } else if (rowField === 'Horário de atendimento:') {
              response.attendanceSchedule = body;
            } else {
              throw new Error('SIGAA: Label not found.');
            }
          }
          break;
        }
        case 'Cronograma de Aulas': {
          const schedule = [];
          for (const row of rows) {
            const startDateElement = page.$(row).children('td').eq(0);
            const endDateElement = page.$(row).children('td').eq(1);
            const bodyElement = page.$(row).children('td').eq(2);

            const startDateString = this.parser.removeTagsHtml(
              startDateElement.html()
            );

            let startDate;
            if (startDateString) {
              try {
                const dates = this.parser.parseDates(startDateString, 1);
                startDate = dates[0];
                // eslint-disable-next-line no-empty
              } catch (err) {}
            }

            const endDateString = this.parser.removeTagsHtml(
              endDateElement.html()
            );

            let endDate;
            if (endDateString) {
              try {
                const dates = this.parser.parseDates(endDateString, 1);
                endDate = dates[0];
                // eslint-disable-next-line no-empty
              } catch (err) {}
            }

            const description = this.parser.removeTagsHtml(bodyElement.html());

            schedule.push({
              description,
              startDate,
              endDate
            });
          }
          response.schedule = schedule;
          break;
        }
        case 'Avaliações': {
          const evaluations: Exam[] = [];
          for (const row of rows) {
            const dateElement = page.$(row).children('td').eq(0);

            const descriptionElement = page.$(row).children('td').eq(1);
            const dateString = this.parser.removeTagsHtml(dateElement.html());
            let date;
            if (dateString) {
              try {
                const dates = this.parser.parseDates(dateString, 1);
                date = dates[0];
                // eslint-disable-next-line no-empty
              } catch (err) {}
            }

            const descriptionText = this.parser.removeTagsHtml(
              descriptionElement.html()
            );

            evaluations.push({
              description: descriptionText,
              date
            });
          }
          response.evaluations = evaluations;

          break;
        }
        case 'Referências Básicas':
        case 'Referências Complementares': {
          const references = [];
          for (const row of rows) {
            const referenceTypeElement = page.$(row).find('td').eq(0);

            const referenceType = this.parser.removeTagsHtml(
              referenceTypeElement.html()
            );
            const descriptionElement = page.$(row).children('td').eq(1);

            const descriptionText = this.parser.removeTagsHtmlKeepingEmphasis(
              descriptionElement.html()
            );
            references.push({
              description: descriptionText,
              type: referenceType
            });
          }
          if (title === 'Referências Básicas') {
            response.basicReferences = references;
          } else if (title === 'Referências Complementares') {
            response.supplementaryReferences = references;
          }

          break;
        }
        default:
          console.log(
            'WARNING:Education plan table title not recognized:' + title
          );
      }
    }
    return response;
  }
}
